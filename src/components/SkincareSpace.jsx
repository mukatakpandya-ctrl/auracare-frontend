import React, { useState, useEffect, useRef } from 'react';
import './SpaceShared.css';
import { apiGetSkincareSpace, apiAnalyzeSkinImage } from '../api';

function SkincareSpace({ userData, setUserData }) {
  const [activeFilter, setActiveFilter] = useState("All");
  const [routineSteps, setRoutineSteps] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [photoReady, setPhotoReady] = useState(!!userData?.lastSkinAnalysis);
  const fileInputRef = useRef(null);

  const filters = ["All", "AM", "PM"];
  const filtered = activeFilter === "All" ? routineSteps : routineSteps.filter(s => s.time === activeFilter);

  const hasFetched = useRef(false);

  useEffect(() => {
    if (!photoReady) return;
    if (hasFetched.current) return;
    hasFetched.current = true;

    const fetchData = async () => {
      setLoading(true);
      try {
        const data = await apiGetSkincareSpace();
        if (data.routine && Array.isArray(data.routine) && data.routine.length > 0) {
          setRoutineSteps(data.routine);
          if (data.products && Array.isArray(data.products)) {
            setProducts(data.products);
          }
        } else {
          setPhotoReady(false);
        }
      } catch (err) {
        console.error("Failed to load skincare space data:", err);
      }
      setLoading(false);
    };
    fetchData();
  }, [photoReady]);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    setUploadError(null);
    try {
      const result = await apiAnalyzeSkinImage(file);
      if (result.error === "not_skin") {
        setUploadError("This photo doesn't contain a clear view of your skin or face. Please upload a clear selfie.");
      } else if (result.analysis) {
        if (result.routine) setRoutineSteps(result.routine);
        if (result.products) setProducts(result.products);
        hasFetched.current = true;
        setPhotoReady(true);
        if (setUserData) setUserData(prev => ({ ...prev, lastSkinAnalysis: result.analysis }));
      } else {
        setUploadError("Analysis failed. Please try a clearer photo.");
      }
    } catch (err) {
      setUploadError("Failed to analyze skin photo. Please try again.");
    }
    setUploading(false);
  };

  return (
    <div className="space-wrapper">
      <div className="space-hero skincare-hero">
        <div className="space-hero-text">
          <span className="space-tag">Skincare</span>
          <h2>Your Glow Protocol</h2>
          <p>A {userData?.skinType || "personalised"}-skin routine, built around your concerns and lifestyle.</p>
        </div>
      </div>

      <div className="space-body">
        {!photoReady ? (
          <div className="section-row" style={{ marginTop: "40px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 20px", background: "#f0ebe5", borderRadius: "20px", border: "1px solid #ddd7d0" }}>
            <h3 className="section-title" style={{ marginBottom: "16px" }}>Initialize Your Space</h3>
            <p style={{ textAlign: "center", color: "#6a5e56", marginBottom: "24px", fontFamily: "'Playfair Display', serif", fontSize: "1.1rem", maxWidth: "500px", lineHeight: "1.6" }}>
              To curate your hyper-personalized Skincare Space, we need a clear selfie. Our AI will analyze your skin type, texture, and concerns to generate exact recommendations.
            </p>
            {uploadError && (
              <p style={{ color: "#9a4040", marginBottom: "20px", maxWidth: "400px", textAlign: "center", fontSize: "0.85rem" }}>
                {uploadError}
              </p>
            )}
            <input 
              type="file" 
              accept="image/*" 
              ref={fileInputRef} 
              style={{ display: "none" }} 
              onChange={handleUpload} 
            />
            <button 
              style={{ padding: "12px 32px", borderRadius: "40px", background: "#2a2420", color: "#fff", fontFamily: "'Playfair Display', serif", fontSize: "1rem", border: "none", cursor: "pointer", transition: "0.2s ease" }}
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? "Analyzing..." : "Upload Selfie"}
            </button>
          </div>
        ) : (
          <>
            {loading && <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>Generating your personalized routine…</p>}

            {!loading && routineSteps.length === 0 && products.length === 0 && (
              <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>No data available right now. Please try again later.</p>
            )}

        {routineSteps.length > 0 && (
          <>
            <div className="section-row">
              <h3 className="section-title">Daily Routine</h3>
              <div className="filter-tabs">
                {filters.map(f => (
                  <button key={f} className={`filter-tab${activeFilter === f ? " active" : ""}`} onClick={() => setActiveFilter(f)}>{f}</button>
                ))}
              </div>
            </div>

            <div className="routine-list">
              {filtered.map((item, i) => (
                <div className="routine-item" key={item.step || i}>
                  <div className="routine-step-num">{item.step || String(i + 1).padStart(2, "0")}</div>
                  <div className="routine-info">
                    <div className="routine-name-row">
                      <span className="routine-name">{item.name}</span>
                      <span className="routine-badge">{item.tag}</span>
                    </div>
                    <p className="routine-desc">{item.desc}</p>
                  </div>
                  <div className="routine-time">{item.time}</div>
                </div>
              ))}
            </div>
          </>
        )}

        {products.length > 0 && (
          <>
            <h3 className="section-title" style={{ marginTop: "44px" }}>Recommended Products</h3>
            <div className="product-grid">
              {products.map((p, i) => (
                <div className="product-card" key={i}>
                  <div className="product-dot" />
                  <div className="product-info">
                    <span className="product-name">{p.name}</span>
                    <span className="product-brand">{p.brand}</span>
                  </div>
                  <div className="product-meta">
                    <span className="product-concern">{p.concern}</span>
                    <span className="product-rating">★ {p.rating}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        </>
      )}
      </div>
    </div>
  );
}

export default SkincareSpace;
