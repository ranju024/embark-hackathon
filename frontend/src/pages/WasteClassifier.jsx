import { useEffect, useState } from "react";
import { classifyWaste, submitWasteFeedback } from "../api";

const CATEGORIES = [
  "Cardboard", "Food Organics", "Glass", "Metal",
  "Miscellaneous Trash", "Paper", "Plastic",
  "Textile Trash", "Vegetation", "Hazardous / Special Handling",
];

export default function WasteClassifier() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [result, setResult] = useState(null);
  const [corrected, setCorrected] = useState("");
  const [keepImage, setKeepImage] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }

    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFile = (event) => {
    const selected = event.target.files?.[0];
    setError("");
    setMessage("");
    setResult(null);
    setCorrected("");
    setKeepImage(false);

    if (!selected) {
      setFile(null);
      return;
    }

    if (!selected.type.startsWith("image/")) {
      setError("Please select an image file.");
      setFile(null);
      return;
    }

    if (selected.size > 8 * 1024 * 1024) {
      setError("Image must be 8 MB or smaller.");
      setFile(null);
      return;
    }

    setFile(selected);
  };

  const handleClassify = async () => {
    if (!file || loading) return;

    setLoading(true);
    setError("");
    setMessage("");
    setResult(null);

    try {
      const data = await classifyWaste(file);
      setResult(data);
      setCorrected(data.prediction?.label || "");
    } catch (err) {
      setError(err.response?.data?.detail || "Could not classify this image. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleFeedback = async () => {
    if (!result || !corrected || feedbackLoading) return;

    setFeedbackLoading(true);
    setError("");
    setMessage("");

    try {
      const data = await submitWasteFeedback({
        original_label: result.feedback.original_label,
        corrected_label: corrected,
        confidence: result.feedback.confidence,
        include_in_training: String(keepImage),
        image: keepImage ? file : null,
      });
      setMessage(data.message);
      setResult(null);
      setFile(null);
      setCorrected("");
      setKeepImage(false);
    } catch (err) {
      setError(err.response?.data?.detail || "Could not submit your correction.");
    } finally {
      setFeedbackLoading(false);
    }
  };

  const prediction = result?.prediction;
  const guidance = result?.guidance;

  return (
    <div className="page-container ww-classifier-page">
      <section className="ww-classifier-hero">
        <span className="ww-classifier-kicker">SMART WASTE SORTING</span>
        <h1>Know your waste.</h1>
        <p>Upload a photo to identify the waste category and get sorting and handling guidance.</p>
      </section>

      <section className="ww-classifier-upload card">
        <div className="ww-classifier-section-heading">
          <div>
            <span className="ww-classifier-step">01 / UPLOAD</span>
            <h2>Choose a waste photo</h2>
          </div>
          {file && <button className="btn btn-sm btn-outline" onClick={() => {
            setFile(null);
            setResult(null);
            setMessage("");
            setError("");
          }}>Remove</button>}
        </div>

        <label className="ww-classifier-drop">
          {preview ? (
            <img src={preview} alt="Selected waste" />
          ) : (
            <>
              <span className="ww-classifier-upload-icon">+</span>
              <strong>Choose an image</strong>
              <span>JPG, PNG or WEBP · Maximum 8 MB</span>
            </>
          )}
          <input type="file" accept="image/*" onChange={handleFile} />
        </label>

        <button className="btn btn-primary ww-classifier-submit" onClick={handleClassify} disabled={!file || loading}>
          {loading ? "Analysing image..." : "Identify waste"}
        </button>
      </section>

      {error && <div className="alert alert-error">{error}</div>}
      {message && <div className="alert alert-success">{message}</div>}

      {result && prediction && (
        <section className="ww-classifier-result">
          <div className="ww-classifier-section-heading">
            <div>
              <span className="ww-classifier-step">02 / RESULT</span>
              <h2>Waste sorting result</h2>
            </div>
            <span className={result.needs_manual_check ? "pill pill-warning" : "pill pill-success"}>
              {result.needs_manual_check ? "Check manually" : "AI prediction"}
            </span>
          </div>

          <div className="ww-classifier-result-grid">
            <div className="ww-classifier-result-image">
              <img src={preview} alt="Classified waste" />
            </div>
            <div className="ww-classifier-result-details card">
            <span className="ww-classifier-label">WASTE CATEGORY</span>
            <h3>{prediction.label}</h3>
            <div className="ww-classifier-bin">
                <span>Suggested bin</span>
                <strong>{guidance?.bin_color || "Check manually"}</strong>
                <small>{guidance?.bin_label}</small>
            </div>
            </div>
          </div>

          <div className="card ww-classifier-guidance">
            <span className="ww-classifier-label">HANDLING GUIDANCE</span>
            <p>{guidance?.instructions}</p>
            <p className="ww-classifier-disclaimer">{result.disclaimer}</p>
          </div>

          <div className="card ww-classifier-feedback">
            <span className="ww-classifier-step">03 / YOUR FEEDBACK</span>
            <h2>Is this prediction correct?</h2>
            <p>Help improve waste identification by correcting a wrong category.</p>

            <label htmlFor="corrected-category">Correct category</label>
            <select id="corrected-category" value={corrected} onChange={(e) => setCorrected(e.target.value)}>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>

            <label className="ww-classifier-consent">
              <input type="checkbox" checked={keepImage} onChange={(e) => setKeepImage(e.target.checked)} />
              <span>
                Allow this image to be retained for future model training.
                <small>Without consent, only your category correction is saved.</small>
              </span>
            </label>

            <button className="btn btn-primary" onClick={handleFeedback} disabled={feedbackLoading}>
              {feedbackLoading ? "Submitting..." : "Submit feedback"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
