import { useEffect, useRef, useState } from "react";
import { createComplianceCheck, getPendingReviews, lookupHousehold, reviewComplianceCheck } from "../api/compliance";
import CameraCapture from "../components/CameraCapture";
import QrScanner from "../components/QrScanner";
import { Alert, EmptyState, Field, PageHeader, StatusPill } from "../components/ui";
import { formatApiError } from "../lib/errors";
import PhotoGallery from "../components/PhotoGallery";
const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const CATEGORIES = ["Cardboard", "Food Organics", "Glass", "Metal", "Miscellaneous Trash", "Paper", "Plastic", "Textile Trash", "Vegetation", "Hazardous / Special Handling"];
const STATUS_LABELS = { compliant: "Compliant", non_compliant: "Non-compliant", pending_review: "Pending review" };
const WINDOW_LABELS = { morning: "Morning", midday: "Midday", afternoon: "Afternoon" };
const formatWeight = (value) => Number(value || 0).toFixed(2);
function WasteItems({ items, legacyType, total }) {
  if (!items?.length) return <p className="list-item-meta">{legacyType ? `Historical record · ${legacyType}` : "Historical record"} · {total} kg</p>;
  return <div className="stack">{items.map((item) => <p className="list-item-meta" key={item.category}>{item.category}: {formatWeight(item.weight_kg)} kg</p>)}<p className="list-item-meta"><strong>Total: {formatWeight(total)} kg</strong></p></div>;
}
function HouseholdPanel({ household, onClear }) {
  const { perks, compliance } = household;
  const hasPerks = perks.assisted_segregation || perks.priority_window || perks.compost_pickup;
  return (
    <div className="card mb">
      <div className="card-header"><span className="eyebrow">Household</span><button type="button" className="btn btn-outline btn-sm" onClick={onClear}>Change</button></div>
      <h3 style={{ marginBottom: 2 }}>{household.owner_name}</h3>
      <p className="muted" style={{ marginBottom: 0 }}>Ward {household.ward_number} · House {household.house_number}{household.phone_number && <> · <a href={`tel:${household.phone_number}`}>{household.phone_number}</a></>}</p>
      <div className="perk-pills">
        {household.plan ? <span className="pill pill-success">{household.plan}</span> : <span className="pill pill-neutral">Free plan</span>}
        {perks.priority_window && <span className="pill pill-neutral">Priority: {WINDOW_LABELS[perks.priority_window] || perks.priority_window}</span>}
        {perks.compost_pickup && <span className="pill pill-neutral">Compost pickup</span>}
        {!hasPerks && household.plan && <span className="pill pill-neutral">No extra perks</span>}
      </div>
      {perks.assisted_segregation && <Alert kind="warning">Assisted segregation: sort this household's waste for them. They earn fewer points and never lose any.</Alert>}
      <div className="facts">
        <div className="fact"><p className="value">{household.points}</p><p className="label">GreenPoints · {household.tier}</p></div>
        <div className="fact"><p className="value">{compliance.rate !== null ? `${compliance.rate}%` : "—"}</p><p className="label">Compliance rate</p></div>
        <div className="fact"><p className="value">{compliance.pending}</p><p className="label">Awaiting review</p></div>
        <div className="fact"><p className="value">{household.open_complaints}</p><p className="label">Open complaints</p></div>
      </div>
      {household.recent_checks.length > 0 && <div className="mt"><span className="eyebrow">Recent checks</span>{household.recent_checks.map((check) => <div key={check.id} className="list-item wrap-mobile"><div className="list-item-main"><p className="list-item-title">{new Date(check.checked_at).toLocaleDateString()}</p><WasteItems items={check.waste_items} legacyType={check.waste_type} total={check.weight_kg} /></div><StatusPill status={check.status}>{STATUS_LABELS[check.status] || check.status}</StatusPill></div>)}</div>}
    </div>
  );
}
function Compliance({ role }) {
  const isCollector = role === "collector";
  const isAdmin = role === "admin";
  const [ward, setWard] = useState("");
  const [house, setHouse] = useState("");
  const [household, setHousehold] = useState(null);
  const [finding, setFinding] = useState(false);
  const [findError, setFindError] = useState("");
  const [scanning, setScanning] = useState(false);
  const houseRef = useRef(null);
  const [photos, setPhotos] = useState([]);
  const [photoError, setPhotoError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [categories, setCategories] = useState([{ category: "Food Organics", weight_kg: "" }]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef(null);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const [pending, setPending] = useState([]);
  const [pendingError, setPendingError] = useState("");
  const [busyReviewId, setBusyReviewId] = useState(null);
  const totalWeight = categories.reduce((sum, item) => sum + (Number(item.weight_kg) || 0), 0);
  const loadPending = async () => {
    setPendingError("");
    try { setPending(await getPendingReviews()); }
    catch (err) { setPendingError(formatApiError(err, "Couldn't load the review queue.")); }
  };
  useEffect(() => { if (isAdmin) loadPending(); }, [isAdmin]);
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.url)), []);
  const find = async (params) => {
    setFindError("");
    setMessage("");
    setFinding(true);
    try {
      const result = await lookupHousehold(params);
      setHousehold(result);
      if (params.qr) { setWard(String(result.ward_number)); setHouse(result.house_number); }
    } catch (err) {
      setHousehold(null);
      setFindError(formatApiError(err, "Could not find that household."));
    } finally { setFinding(false); }
  };
  const handleFind = (event) => { event.preventDefault(); find({ ward: ward.trim(), house: house.trim() }); };
  const handleScan = (code) => { setScanning(false); find({ qr: code }); };
  const clearHousehold = () => { setHousehold(null); setHouse(""); setError(""); setMessage(""); houseRef.current?.focus(); };
  const addFiles = (fileList) => {
    const current = photosRef.current;
    const added = [];
    let problem = "";
    for (const file of Array.from(fileList || [])) {
      if (current.length + added.length >= MAX_PHOTOS) { problem = `You can add up to ${MAX_PHOTOS} photos.`; break; }
      if (!file.type.startsWith("image/")) { problem = "Only image files can be added."; continue; }
      if (file.size > MAX_PHOTO_BYTES) { problem = "Each photo must be under 10 MB."; continue; }
      added.push({ id: `${file.name}-${file.size}-${Date.now()}-${added.length}`, file, url: URL.createObjectURL(file) });
    }
    setPhotoError(problem);
    if (added.length) setPhotos([...current, ...added]);
  };
  const removePhoto = (id) => {
    const target = photosRef.current.find((photo) => photo.id === id);
    if (target) URL.revokeObjectURL(target.url);
    setPhotos(photosRef.current.filter((photo) => photo.id !== id));
    setPhotoError("");
  };
  const updateCategory = (index, field, value) => setCategories((current) => current.map((item, i) => i === index ? { ...item, [field]: value } : item));
  const addCategory = () => {
    const available = CATEGORIES.find((category) => !categories.some((item) => item.category === category));
    if (available) setCategories([...categories, { category: available, weight_kg: "" }]);
  };
  const removeCategory = (index) => { if (categories.length > 1) setCategories(categories.filter((_, i) => i !== index)); };
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!household) return setError("Find a household first.");
    if (!photos.length) return setError("Add at least one photo.");
    if (categories.some((item) => !item.category || !item.weight_kg || !Number.isFinite(Number(item.weight_kg)) || Number(item.weight_kg) <= 0)) return setError("Select a category and enter a valid weight above 0 kg for every row.");
    if (categories.some((item) => Number(item.weight_kg) > 9999.99 || !/^\d+(\.\d{1,2})?$/.test(item.weight_kg))) return setError("Each weight must have at most 2 decimal places and cannot exceed 9999.99 kg.");
    if (totalWeight > 9999.99) return setError("Total weight cannot exceed 9999.99 kg.");
    setSubmitting(true);
    try {
      await createComplianceCheck({ householdId: household.id, photos: photos.map((photo) => photo.file), categories, notes });
      setMessage(`Check submitted for Ward ${household.ward_number}, House ${household.house_number}. It's waiting for review.`);
      photos.forEach((photo) => URL.revokeObjectURL(photo.url));
      setPhotos([]);
      setCategories([{ category: "Food Organics", weight_kg: "" }]);
      setNotes("");
      setHousehold(null);
      setHouse("");
      houseRef.current?.focus();
    } catch (err) { setError(formatApiError(err, "Submission failed. Please try again.")); }
    finally { setSubmitting(false); }
  };
  const handleReview = async (id, decision) => {
    setBusyReviewId(id);
    setPendingError("");
    try { await reviewComplianceCheck(id, decision); await loadPending(); }
    catch (err) { setPendingError(formatApiError(err, "Could not save the review.")); }
    finally { setBusyReviewId(null); }
  };
  return (
    <div className="page-container">
      <PageHeader eyebrow={isCollector ? "COLLECTOR WORKSPACE" : "ADMIN REVIEW"} title={isCollector ? "Collection desk" : "Verify collections"} subtitle={isCollector ? "Find a household, record the collected waste and submit it for review." : "Review collection records submitted by your collectors."} />
      <Alert kind="success">{message}</Alert>
      {isCollector && <>
        {scanning && <QrScanner onScan={handleScan} onClose={() => setScanning(false)} />}
        {cameraOpen && <CameraCapture count={photos.length} max={MAX_PHOTOS} onCapture={(file) => addFiles([file])} onClose={() => setCameraOpen(false)} />}
        <div className="card mb">
          <div className="card-header"><span className="eyebrow">1. Find the household</span></div>
          <form onSubmit={handleFind} className="stack">
            <div className="scan-row">
              <input type="number" min="1" max="29" inputMode="numeric" value={ward} onChange={(e) => setWard(e.target.value)} placeholder="Ward" aria-label="Ward number" required />
              <input ref={houseRef} value={house} onChange={(e) => setHouse(e.target.value)} placeholder="House no." aria-label="House number" autoComplete="off" required style={{ flex: 2 }} />
              <button type="submit" className="btn btn-primary" disabled={finding}>{finding ? "..." : "Find"}</button>
            </div>
            <button type="button" className="btn btn-outline" onClick={() => setScanning(true)}>📷 Scan household QR</button>
          </form>
          <Alert kind="error">{findError}</Alert>
        </div>
        {household && <HouseholdPanel household={household} onClear={clearHousehold} />}
        {household && <div className="card mb">
          <div className="card-header"><span className="eyebrow">2. Record the check</span></div>
          <form onSubmit={handleSubmit} className="stack">
            <div className="field">
              <span className="field-label">Photos of the waste ({photos.length} of {MAX_PHOTOS})</span>
              <div className="actions">
                <button type="button" className="btn btn-outline" onClick={() => setCameraOpen(true)} disabled={photos.length >= MAX_PHOTOS}>📷 Take photo</button>
                <button type="button" className="btn btn-outline" onClick={() => fileInputRef.current?.click()} disabled={photos.length >= MAX_PHOTOS}>Choose files</button>
                <input ref={fileInputRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              </div>
              <span className="field-hint">Clear photos of the bags, with the colours visible.</span>
              {photoError && <span className="field-error">{photoError}</span>}
            </div>
            {photos.length > 0 && <div className="photo-grid">{photos.map((photo) => <div key={photo.id} className="photo-item"><img src={photo.url} alt="Selected waste" /><button type="button" className="photo-remove" aria-label="Remove photo" onClick={() => removePhoto(photo.id)}>×</button></div>)}</div>}
            <div className="field">
              <span className="field-label">Waste categories and weights</span>
              <span className="field-hint">Add every type of waste collected and enter its individual weight.</span>
              {categories.map((item, index) => {
                const usedByOthers = categories.filter((_, i) => i !== index).map((row) => row.category);
                return <div className="scan-row" key={index}>
                  <select value={item.category} onChange={(e) => updateCategory(index, "category", e.target.value)} aria-label={`Waste category ${index + 1}`} required style={{ flex: 2, minWidth: 0 }}>
                    {CATEGORIES.map((category) => <option key={category} value={category} disabled={usedByOthers.includes(category)}>{category}</option>)}
                  </select>
                  <input type="number" min="0.01" max="9999.99" step="0.01" inputMode="decimal" placeholder="Weight (kg)" aria-label={`Weight for ${item.category}`} value={item.weight_kg} onChange={(e) => updateCategory(index, "weight_kg", e.target.value)} required style={{ flex: 1, minWidth: 0 }} />
                  {categories.length > 1 && <button type="button" className="btn btn-outline btn-sm" onClick={() => removeCategory(index)} aria-label="Remove category">×</button>}
                </div>;
              })}
              <button type="button" className="btn btn-outline btn-sm" onClick={addCategory} disabled={categories.length >= CATEGORIES.length}>+ Add category</button>
              <div className="fact mt-sm"><p className="value">{formatWeight(totalWeight)} kg</p><p className="label">Calculated total weight</p></div>
            </div>
            <Field label="Notes (optional)"><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Anything the reviewer should know" /></Field>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Submitting..." : "Submit check"}</button>
          </form>
          <Alert kind="error">{error}</Alert>
        </div>}
      </>}
      {isAdmin && <div className="card">
        <div className="card-header"><span className="eyebrow">Pending review</span>{pending.length > 0 && <span className="pill pill-warning">{pending.length} waiting</span>}</div>
        <Alert kind="error">{pendingError}</Alert>
        {pending.length === 0 && !pendingError && <EmptyState icon="check" title="All caught up">Nothing is waiting for review.</EmptyState>}
        {pending.map((item) => <div key={item.id} className="list-item align-start wrap-mobile">
          <div className="list-item-main">
            <p className="list-item-title">Ward {item.ward_number} · House {item.house_number} · {item.owner_name}</p>
            <WasteItems items={item.waste_items} legacyType={item.waste_type} total={item.weight_kg} />
            <p className="list-item-meta">{new Date(item.checked_at).toLocaleString()}</p>
            {item.collector_username && <p className="list-item-meta">Submitted by: {item.collector_username}</p>}
            {item.notes && <p className="list-item-meta">Notes: {item.notes}</p>}
            <div className="mt-sm"><PhotoGallery urls={item.photo_urls} alt="Waste photo" /></div>
            <div className="actions actions-stack mt-sm">
              <button type="button" className="btn btn-primary btn-sm" disabled={busyReviewId === item.id} onClick={() => handleReview(item.id, "compliant")}>{busyReviewId === item.id ? "Saving..." : "Mark compliant"}</button>
              <button type="button" className="btn btn-accent btn-sm" disabled={busyReviewId === item.id} onClick={() => handleReview(item.id, "non_compliant")}>{busyReviewId === item.id ? "Saving..." : "Mark non-compliant"}</button>
            </div>
          </div>
        </div>)}
      </div>}
    </div>
  );
}
export default Compliance;
