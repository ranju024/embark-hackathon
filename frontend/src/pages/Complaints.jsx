import { useEffect, useState } from "react";
import {
  getComplaints, getAppealableChecks, fileComplaint,
  startComplaintReview, resolveComplaint,
} from "../api/complaints";
import { Alert, EmptyState, Field, PageHeader, Spinner, StatusPill } from "../components/ui";
import { formatApiError } from "../lib/errors";
import PhotoGallery from "../components/PhotoGallery";
import { useModalBehavior } from "../lib/useCamera";

const CATEGORY_OPTIONS = [
  ["missed_pickup", "Missed pickup"],
  ["bin_or_bag_issue", "Bin or bag issue"],
  ["collector_conduct", "Collector conduct"],
  ["illegal_dumping", "Illegal dumping"],
  ["appeal", "Appeal a compliance result"],
  ["other", "Other"],
];

const STATUS_TABS = [
  ["active", "Active"],
  ["open", "Open"],
  ["under_review", "Under review"],
  ["resolved", "Resolved"],
  ["rejected", "Rejected"],
];

function ComplaintDetails({ complaint }) {
  const photoUrls = [
    ...(complaint.photo ? [complaint.photo] : []),
    ...(complaint.evidence_photos || []).map(item => item.image),
  ];

  return (
    <>
      <p className="complaint-description">{complaint.description}</p>
      {complaint.check_summary && (
        <p className="list-item-meta">
          Appeal against the {new Date(complaint.check_summary.date).toLocaleDateString()} check: {complaint.check_summary.waste_type}, {complaint.check_summary.weight_kg.toFixed(2)} kg, marked {complaint.check_summary.status.replace("_", " ")}.
        </p>
      )}
      {photoUrls.length > 0 && <div className="complaint-evidence"><span>Evidence ({photoUrls.length})</span><PhotoGallery urls={photoUrls} size={104} alt="Complaint evidence" /></div>}
      {complaint.resolution_notes && (
        <div className="callout">
          <strong>Officer's response{complaint.handled_by_username ? ` (${complaint.handled_by_username})` : ""}:</strong> {complaint.resolution_notes}
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------- resident */
function ResidentComplaintDetails({ complaint, onClose }) {
  useModalBehavior(onClose);
  return (
    <div className="complaint-detail-overlay" role="dialog" aria-modal="true" aria-label="Complaint details" onClick={onClose}>
      <section className="complaint-detail-modal" onClick={e => e.stopPropagation()}>
        <div className="complaint-detail-head">
          <div><span>YOUR SUBMISSION</span><h2>{complaint.category_display}</h2><p>Filed {new Date(complaint.created_at).toLocaleDateString()}</p></div>
          <button type="button" className="complaint-detail-close" onClick={onClose} aria-label="Close details">×</button>
        </div>
        <div className="complaint-detail-body">
          <div className="complaint-detail-meta">
            <div><span>Status</span><StatusPill status={complaint.status}>{complaint.status_display}</StatusPill></div>
            <div><span>Submitted</span><strong>{new Date(complaint.created_at).toLocaleDateString()}</strong></div>
          </div>
          <ComplaintDetails complaint={complaint} />
        </div>
      </section>
    </div>
  );
}

function ResidentComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [appealable, setAppealable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [category, setCategory] = useState("missed_pickup");
  const [checkId, setCheckId] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState([]);
  const [fileKey, setFileKey] = useState(0);
  const [previews, setPreviews] = useState([]);
  const [selected, setSelected] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const urls = photos.map(file => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [photos]);

  const load = async () => {
    try {
      const [complaintData, appealableData] = await Promise.all([getComplaints(), getAppealableChecks()]);
      setComplaints(complaintData);
      setAppealable(appealableData);
    } catch {
      setLoadError("Couldn't load your complaints. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async e => {
    e.preventDefault();
    setMessage("");
    setError("");
    setSubmitting(true);
    try {
      await fileComplaint({ category, description, complianceCheckId: category === "appeal" ? checkId : null, photos });
      setMessage(category === "appeal" ? "Your appeal has been submitted." : "Your complaint has been submitted.");
      setDescription("");
      setCheckId("");
      setPhotos([]);
      setFileKey(k => k + 1);
      await load();
    } catch (err) {
      setError(formatApiError(err, "Could not submit. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Spinner />;
  if (loadError) return <Alert kind="error">{loadError}</Alert>;

  const isAppeal = category === "appeal";

  return (
    <div className="resident-complaints">
      <section className="resident-complaint-form">
        <div className="resident-form-heading">
          <div><span>WE'RE LISTENING</span><h2>Tell us what happened.</h2><p>Report a collection issue or appeal a compliance result.</p></div>
          <div className="resident-form-mark" aria-hidden="true">01</div>
        </div>
        <form onSubmit={handleSubmit} className="resident-form-fields">
          <Field label="What is this about?">
            <select value={category} onChange={e => setCategory(e.target.value)}>
              {CATEGORY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
          {isAppeal && (appealable.length > 0 ? (
            <Field label="Choose the result to appeal" hint="Appeals must be submitted within 7 days of review.">
              <select value={checkId} onChange={e => setCheckId(e.target.value)} required>
                <option value="">Select a result</option>
                {appealable.map(c => <option key={c.id} value={c.id}>{new Date(c.checked_on).toLocaleDateString()} · {c.waste_type}, {Number(c.weight_kg).toFixed(2)} kg (appeal by {new Date(c.appeal_deadline).toLocaleDateString()})</option>)}
              </select>
            </Field>
          ) : <Alert kind="info">There are no results available to appeal right now.</Alert>)}
          <Field label={isAppeal ? "Why should this result change?" : "Describe the problem"} hint="Please include the important details. Maximum 1,000 characters.">
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={5} maxLength={1000} minLength={10} required placeholder={isAppeal ? "Explain why you believe the result should be reviewed..." : "Tell us what happened, and where or when it happened..."} />
            <div className="resident-character-count">{description.length}/1000</div>
          </Field>
          <Field label="Add evidence photos" hint="Optional · Up to 5 images · Maximum 5 MB each">
            <label className="resident-upload">
              <input key={fileKey} type="file" accept="image/*" multiple onChange={e => { const selected = Array.from(e.target.files || []); setPhotos(prev => [...prev, ...selected].slice(0, 5)); }} />
              <span className="resident-upload-icon">＋</span>
              <span><strong>Choose photos</strong><small>JPG, PNG or other image formats</small></span>
            </label>
            {previews.length > 0 && <div className="resident-photo-previews">{previews.map((url, i) => <div className="resident-photo-preview" key={`${url}-${i}`}><img src={url} alt={`Selected evidence ${i + 1}`} /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => { setPhotos(current => current.filter((_, index) => index !== i)); setFileKey(k => k + 1); }}>×</button></div>)}</div>}
          </Field>
          <Alert kind="success">{message}</Alert>
          <Alert kind="error">{error}</Alert>
          <button type="submit" className="resident-submit-btn" disabled={submitting || (isAppeal && (!checkId || appealable.length === 0))}>
            {submitting ? "Submitting..." : isAppeal ? "Submit appeal" : "Submit complaint"} <span>→</span>
          </button>
        </form>
      </section>

      <section className="resident-complaint-history">
        <div className="resident-history-heading"><div><span>YOUR ACTIVITY</span><h2>Complaint history</h2></div><p>{complaints.length} {complaints.length === 1 ? "submission" : "submissions"}</p></div>
        {complaints.length === 0 ? (
          <div className="resident-history-empty"><span>01</span><div><h3>Nothing filed yet.</h3><p>Your complaints and appeals will appear here after submission.</p></div></div>
        ) : (
          <div className="resident-history-list">
            {complaints.map((c, i) => (
              <article className="resident-history-row" key={c.id}>
                <div className="resident-history-number">#{i + 1}</div>
                <div className="resident-history-info"><h3>{c.category_display}</h3><p>Filed {new Date(c.created_at).toLocaleDateString()}</p></div>
                <StatusPill status={c.status}>{c.status_display}</StatusPill>
                <button type="button" className="resident-history-open" onClick={() => setSelected(c)}>Open <span>↗</span></button>
              </article>
            ))}
          </div>
        )}
      </section>
      {selected && <ResidentComplaintDetails complaint={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

/* ---------------------------------------------------------------- staff */
function StaffComplaintCard({ complaint, onOpen }) {
  const date = new Date(complaint.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  return (
    <article className="complaint-row">
      <div className="complaint-row-info">
        <h3>{complaint.category_display} on {date}</h3>
        <p>Ward {complaint.ward_number} · House {complaint.house_number}</p>
      </div>
      <button type="button" className="complaint-open-btn" onClick={() => onOpen(complaint)}>Open</button>
    </article>
  );
}

function StaffComplaintDetails({ complaint, onClose, onChanged }) {
  const [current, setCurrent] = useState(complaint);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useModalBehavior(onClose);

  const isAppeal = !!current.compliance_check;
  const isClosed = current.status === "resolved" || current.status === "rejected";

  const run = async action => {
    setBusy(true);
    setError("");
    try {
      const updated = await action();
      setCurrent(updated);
      setNotes("");
      onChanged();
    } catch (err) {
      setError(formatApiError(err, "Action failed. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="complaint-detail-overlay" role="dialog" aria-modal="true" aria-label="Complaint details" onClick={onClose}>
      <section className="complaint-detail-modal" onClick={e => e.stopPropagation()}>
        <div className="complaint-detail-head">
          <div>
            <span>COMPLAINT DETAILS</span>
            <h2>{current.category_display}</h2>
            <p>Ward {current.ward_number} · House {current.house_number}</p>
          </div>
          <button type="button" className="complaint-detail-close" onClick={onClose} aria-label="Close details">×</button>
        </div>

        <div className="complaint-detail-body">
          <div className="complaint-detail-meta">
            <div><span>Household owner</span><strong>{current.owner_name}</strong></div>
            <div><span>Submitted</span><strong>{new Date(current.created_at).toLocaleString()}</strong></div>
            <div><span>Status</span><StatusPill status={current.status}>{current.status_display}</StatusPill></div>
          </div>

          <ComplaintDetails complaint={current} />

          {!isClosed && (
            <div className="complaint-staff-actions">
              {current.status === "open" && (
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => run(() => startComplaintReview(current.id))}>Start review</button>
              )}
              <Field label="Your response" hint="The resident will be able to read this. Required to close the complaint.">
                <textarea value={notes} onChange={e => setNotes(e.target.value)} maxLength={300} rows={3} />
              </Field>
              <div className="actions actions-stack">
                <button type="button" className="btn btn-primary" disabled={busy || !notes.trim()} onClick={() => run(() => resolveComplaint(current.id, "resolved", notes))}>{isAppeal ? "Uphold appeal" : "Mark resolved"}</button>
                <button type="button" className="btn btn-accent" disabled={busy || !notes.trim()} onClick={() => run(() => resolveComplaint(current.id, "rejected", notes))}>{isAppeal ? "Reject appeal" : "Reject"}</button>
              </div>
              {isAppeal && <small className="muted">Upholding an appeal marks the check compliant and restores the household's points.</small>}
            </div>
          )}
          <Alert kind="error">{error}</Alert>
        </div>
      </section>
    </div>
  );
}

function StaffQueue() {
  const [tab, setTab] = useState("active");
  const [wardInput, setWardInput] = useState("");
  const [ward, setWard] = useState("");
  const [complaints, setComplaints] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setComplaints(await getComplaints(tab, ward));
    } catch (err) {
      setError("Couldn't load complaints. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [tab, ward]);

  return (
    <>
      <div className="complaint-filter-panel">
        <div className="tabs complaint-status-tabs" role="tablist" aria-label="Filter complaints by status">
          {STATUS_TABS.map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value} className={`chip${tab === value ? " active" : ""}`} onClick={() => setTab(value)}>{label}</button>
          ))}
        </div>
        <form onSubmit={e => { e.preventDefault(); setWard(wardInput.trim()); }} className="complaint-ward-filter">
          <input type="number" min="1" max="29" value={wardInput} onChange={e => setWardInput(e.target.value)} placeholder="Ward number" aria-label="Filter by ward" />
          <button type="submit" className="btn btn-primary">Filter</button>
          {ward && <button type="button" className="complaint-clear-filter" onClick={() => { setWard(""); setWardInput(""); }}>Clear</button>}
        </form>
      </div>

      <Alert kind="error">{error}</Alert>
      {loading && <Spinner />}
      {!loading && !error && (
        complaints.length === 0 ? (
          <div className="card"><EmptyState icon="check" title="Nothing here">No complaints match these filters.</EmptyState></div>
        ) : (
          <div className="complaint-list">
            {complaints.map(c => <StaffComplaintCard key={c.id} complaint={c} onOpen={setSelected} />)}
          </div>
        )
      )}
      {selected && <StaffComplaintDetails complaint={selected} onClose={() => setSelected(null)} onChanged={load} />}
    </>
  );
}

/* ----------------------------------------------------------------- page */
function Complaints({ isStaff }) {
  return (
    <div className="page-container">
      {isStaff ? (
        <div className="complaint-staff-page">
          <div className="complaint-staff-banner"><span>STAFF WORKSPACE</span><h1>Complaints</h1><p>Review household reports and respond to submitted complaints.</p></div>
          <StaffQueue />
        </div>
      ) : (
        <div className="resident-complaints-page">
          <div className="resident-complaints-banner">
            <span>WASTE WARRIORS RESIDENT SUPPORT</span>
            <h1>Your every concern<br />deserves attention<span>.</span></h1>
            <p>Something didn't go as planned? Let us know. We're here to help keep your neighbourhood clean.</p>
          </div>
          <ResidentComplaints />
        </div>
      )}
    </div>
  );
}

export default Complaints;