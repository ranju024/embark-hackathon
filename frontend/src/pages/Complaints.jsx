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

function ResidentComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [appealable, setAppealable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [category, setCategory] = useState("missed_pickup");
  const [checkId, setCheckId] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState([]);
  const [fileKey, setFileKey] = useState(0); // changing the key clears the file input
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const [complaintData, appealableData] = await Promise.all([getComplaints(), getAppealableChecks()]);
      setComplaints(complaintData);
      setAppealable(appealableData);
    } catch (err) {
      setLoadError("Couldn't load your complaints. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setSubmitting(true);
    try {
      await fileComplaint({
        category,
        description,
        complianceCheckId: category === "appeal" ? checkId : null,
        photos,
      });
      setMessage(category === "appeal" ? "Appeal submitted. An officer will review it." : "Complaint submitted. An officer will review it.");
      setDescription("");
      setCheckId("");
      setPhoto(null);
      setFileKey((k) => k + 1);
      load();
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
    <div className="stack-lg">
      <div className="card">
        <div className="card-header">
          <span className="eyebrow">File a complaint or appeal</span>
        </div>
        <form onSubmit={handleSubmit} className="stack">
          <Field label="What is this about?">
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORY_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Field>

          {isAppeal && (
            appealable.length > 0 ? (
              <Field label="Result to appeal" hint="You can appeal within 7 days of the officer's review.">
                <select value={checkId} onChange={(e) => setCheckId(e.target.value)} required>
                  <option value="">Select a result</option>
                  {appealable.map((c) => (
                    <option key={c.id} value={c.id}>
                      {new Date(c.checked_on).toLocaleDateString()} · {c.waste_type}, {c.weight_kg.toFixed(2)} kg
                      (appeal by {new Date(c.appeal_deadline).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </Field>
            ) : (
              <Alert kind="info">
                No results can be appealed right now. You can appeal a non-compliant result within 7 days of it being reviewed.
              </Alert>
            )
          )}

          <Field
            label={isAppeal ? "Why should this result change?" : "Describe the problem"}
            hint="At least 10 characters."
          >
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              maxLength={1000}
              required
            />
          </Field>

          <Field label="Evidence photos (optional)" hint="Choose up to 5 images. Maximum 5 MB per image.">
            <input key={fileKey} type="file" accept="image/*" multiple onChange={(e) => setPhotos(Array.from(e.target.files || []).slice(0, 5))} />
            {photos.length > 0 && <div className="complaint-selected-photos">{photos.map((photo, i) => <span key={`${photo.name}-${i}`}>{photo.name}</span>)}</div>}
          </Field>

          <button type="submit" className="btn btn-primary" disabled={submitting || (isAppeal && appealable.length === 0)}>
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </form>
        <Alert kind="success">{message}</Alert>
        <Alert kind="error">{error}</Alert>
      </div>

      <div>
        <h3>Your complaints</h3>
        {complaints.length === 0 ? (
          <div className="card">
            <EmptyState icon="check" title="Nothing filed">You haven't filed any complaints.</EmptyState>
          </div>
        ) : (
          <div className="stack">
            {complaints.map((c) => (
              <div key={c.id} className="card">
                <div className="card-header">
                  <div>
                    <p className="list-item-title">{c.category_display}</p>
                    <p className="list-item-meta">Filed {new Date(c.created_at).toLocaleDateString()}</p>
                  </div>
                  <StatusPill status={c.status}>{c.status_display}</StatusPill>
                </div>
                <ComplaintDetails complaint={c} />
              </div>
            ))}
          </div>
        )}
      </div>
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
          <div className="complaint-staff-banner">
            <span>STAFF WORKSPACE</span>
            <h1>Complaints</h1>
            <p>Review household reports and respond to submitted complaints.</p>
          </div>
          <StaffQueue />
        </div>
      ) : (
        <>
          <PageHeader eyebrow="COMPLAINTS & APPEALS" title="Complaints & appeals" subtitle="Tell us about a problem, or appeal a compliance result." />
          <ResidentComplaints />
        </>
      )}
    </div>
  );
}

export default Complaints;