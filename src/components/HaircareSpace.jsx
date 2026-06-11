import React, { useState, useEffect, useRef } from 'react';
import './SpaceShared.css';
import { apiGetHaircareSpace, apiAnalyzeHair } from '../api';

function HaircareSpace({ userData, setUserData }) {
  const [activeDay, setActiveDay] = useState("All");
  const [careSteps, setCareSteps] = useState([]);
  const [products, setProducts] = useState([]);
  const [healthMetrics, setHealthMetrics] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [photoReady, setPhotoReady] = useState(!!userData?.lastHairAnalysis);
  const fileInputRef = useRef(null);

  const days = ["All", "Day 1", "Day 2–4", "Daily", "Weekly"];
  const filtered = activeDay === "All" ? careSteps : careSteps.filter(s => s.day === activeDay);

  const hasFetched = useRef(false);

  useEffect(() => {
    if (!photoReady) return;
    if (hasFetched.current) return;
    hasFetched.current = true;

    const fetchData = async () => {
      setLoading(true);
      try {
        const data = await apiGetHaircareSpace();
        if (data.care_steps && Array.isArray(data.care_steps) && data.care_steps.length > 0) {
          setCareSteps(data.care_steps);
          if (data.products && Array.isArray(data.products)) {
            setProducts(data.products);
          }
          if (data.health_metrics && Array.isArray(data.health_metrics)) {
            setHealthMetrics(data.health_metrics);
          }
        } else {
          setPhotoReady(false);
        }
      } catch (err) {
        console.error("Failed to load haircare space data:", err);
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
      const result = await apiAnalyzeHair(file);
      if (result.error === "not_hair") {
        setUploadError("This doesn't look like a clear photo of your hair. Please upload a clear photo of your scalp or strands so we can measure your Hair Health Index.");
      } else if (result.health_metrics) {
        setHealthMetrics(result.health_metrics);
        if (result.care_steps) setCareSteps(result.care_steps);
        if (result.products) setProducts(result.products);
        hasFetched.current = true;
        setPhotoReady(true);
        if (setUserData) setUserData(prev => ({ ...prev, lastHairAnalysis: result.health_metrics }));
      }
    } catch (err) {
      setUploadError("Failed to analyze hair photo. Please try again.");
    }
    setUploading(false);
  };

  return (
    <div className="space-wrapper">
      <div className="space-hero haircare-hero">
        <div className="space-hero-text">
          <span className="space-tag">Haircare</span>
          <h2>Scalp & Strand Health</h2>
          <p>A {userData?.hairType || "personalised"}-hair regimen for follicle strength and shine.</p>
        </div>
      </div>

      <div className="space-body">
        {!photoReady ? (
          <div className="section-row" style={{ marginTop: "40px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 20px", background: "#f0ebe5", borderRadius: "20px", border: "1px solid #ddd7d0" }}>
            <h3 className="section-title" style={{ marginBottom: "16px" }}>Initialize Your Space</h3>
            <p style={{ textAlign: "center", color: "#6a5e56", marginBottom: "24px", fontFamily: "'Playfair Display', serif", fontSize: "1.1rem", maxWidth: "500px", lineHeight: "1.6" }}>
              To curate your hyper-personalized Haircare Space, we need a clear photo of your hair or scalp. Our AI will analyze your strand strength, moisture levels, and overall health to generate exact recommendations.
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
              {uploading ? "Analyzing..." : "Upload Photo"}
            </button>
          </div>
        ) : (
          <>
            {loading && <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>Generating your personalized haircare routine…</p>}

            {!loading && careSteps.length === 0 && products.length === 0 && healthMetrics.length === 0 && (
              <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>No data available right now. Please try again later.</p>
            )}

        {healthMetrics.length === 0 ? (
          <div className="section-row" style={{ marginTop: "20px", display: "flex", flexDirection: "column", alignItems: "center" }}>
            <h3 className="section-title">Hair Health Index</h3>
            <p style={{ textAlign: "center", color: "#726861", marginBottom: "20px", fontFamily: "'Playfair Display', serif", fontStyle: "italic" }}>
              To personalize your Hair Health Index, please upload a clear photo of your hair or scalp.
            </p>
            {uploadError && (
              <p style={{ color: "#9a4040", marginBottom: "15px", maxWidth: "400px", textAlign: "center", fontSize: "0.85rem" }}>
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
              onClick={() => fileInputRef.current.click()}
              disabled={uploading}
              style={{
                background: "var(--brown, #3d3532)", color: "white", border: "none", 
                padding: "12px 24px", borderRadius: "30px", cursor: "pointer",
                fontFamily: "'Playfair Display', serif", fontSize: "0.9rem"
              }}
            >
              {uploading ? "Analyzing..." : (uploadError ? "Upload Again" : "Upload Hair Photo")}
            </button>
            {uploadError && (
              <button 
                onClick={() => setUploadError(null)}
                style={{
                  background: "transparent", color: "#a39b95", border: "none", 
                  padding: "8px 16px", cursor: "pointer", fontSize: "0.8rem", marginTop: "10px",
                  textDecoration: "underline"
                }}
              >
                Cancel
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="section-row" style={{ marginTop: "20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 className="section-title">Hair Health Index</h3>
            </div>
            <div className="metrics-row">
              {healthMetrics.map((m, i) => (
                <div className="metric-item" key={i}>
                  <div className="metric-bar-wrap">
                    <div className="metric-bar" style={{ width: `${m.value}%`, background: m.color }} />
                  </div>
                  <div className="metric-label-row">
                    <span className="metric-label">{m.label}</span>
                    <span className="metric-value">{m.value}%</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {careSteps.length > 0 && (
          <>
            <div className="section-row" style={{ marginTop: "40px" }}>
              <h3 className="section-title">Care Schedule</h3>
              <div className="filter-tabs">
                {days.map(d => (
                  <button key={d} className={`filter-tab${activeDay === d ? " active" : ""}`} onClick={() => setActiveDay(d)}>{d}</button>
                ))}
              </div>
            </div>

            <div className="routine-list">
              {filtered.map((item, i) => (
                <div className="routine-item" key={i}>
                  <div className="routine-step-num">{String(i + 1).padStart(2, "0")}</div>
                  <div className="routine-info">
                    <div className="routine-name-row">
                      <span className="routine-name">{item.name}</span>
                      <span className="routine-badge">{item.tag}</span>
                    </div>
                    <p className="routine-desc">{item.desc}</p>
                  </div>
                  <div className="routine-time">{item.day}</div>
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

export default HaircareSpace;
