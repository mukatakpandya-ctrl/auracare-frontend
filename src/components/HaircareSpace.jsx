import React, { useState, useEffect, useRef } from 'react';
import './SpaceShared.css';
import { apiGetHaircareSpace, apiStreamAnalyzeHair } from '../api';

// ── Rotating analysis messages shown while AI is thinking ────────────
const HAIRCARE_THINKING_MESSAGES = [
  { icon: "🔬", text: "Scanning strand structure and thickness…" },
  { icon: "💧", text: "Evaluating scalp moisture levels…" },
  { icon: "🧬", text: "Analyzing follicle density and growth patterns…" },
  { icon: "✨", text: "Detecting shine, frizz, and elasticity…" },
  { icon: "🌡️", text: "Assessing environmental damage indicators…" },
  { icon: "🧴", text: "Cross-referencing with your hair type profile…" },
  { icon: "📊", text: "Computing your Hair Health Index…" },
  { icon: "🎯", text: "Matching concerns to targeted treatments…" },
  { icon: "🌿", text: "Selecting restorative products for your hair…" },
  { icon: "💎", text: "Finalizing your strand recovery protocol…" },
];

// Helper to extract objects inside an array like "care_steps": [...] or "health_metrics": [...]
function extractCompletedObjects(text, keyName) {
  const regex = new RegExp(`"${keyName}"\\s*:\\s*\\[`);
  const match = text.match(regex);
  if (!match) return [];

  const startIndex = match.index + match[0].length;
  const objects = [];
  let braceDepth = 0;
  let objectStart = -1;
  let inString = false;
  let escape = false;

  for (let i = startIndex; i < text.length; i++) {
    const char = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === '\\') {
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) {
      continue;
    }

    if (char === '{') {
      if (braceDepth === 0) {
        objectStart = i;
      }
      braceDepth++;
    } else if (char === '}') {
      braceDepth--;
      if (braceDepth === 0 && objectStart !== -1) {
        const objStr = text.substring(objectStart, i + 1);
        try {
          objects.push(JSON.parse(objStr));
        } catch (e) {
          // ignore incomplete objects
        }
      }
    } else if (char === ']') {
      if (braceDepth === 0) {
        break;
      }
    }
  }
  return objects;
}

// Helper to extract a single object
function extractCompletedObject(text, keyName) {
  const regex = new RegExp(`"${keyName}"\\s*:\\s*\\{`);
  const match = text.match(regex);
  if (!match) return null;

  const startIndex = match.index + match[0].indexOf('{');
  let braceDepth = 0;
  let inString = false;
  let escape = false;

  for (let i = startIndex; i < text.length; i++) {
    const char = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (char === '\\') {
      escape = true;
      continue;
    }
    if (char === '"') {
      inString = !inString;
      continue;
    }
    if (inString) {
      continue;
    }

    if (char === '{') {
      braceDepth++;
    } else if (char === '}') {
      braceDepth--;
      if (braceDepth === 0) {
        const objStr = text.substring(startIndex, i + 1);
        try {
          return JSON.parse(objStr);
        } catch (e) {
          return null;
        }
      }
    }
  }
  return null;
}

function HaircareSpace({ userData, setUserData }) {
  const [activeDay, setActiveDay] = useState("All");
  const [careSteps, setCareSteps] = useState([]);
  const [products, setProducts] = useState([]);
  const [healthMetrics, setHealthMetrics] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [photoReady, setPhotoReady] = useState(!!userData?.lastHairAnalysis);
  const [streamDone, setStreamDone] = useState(false);
  const [thinkingPhase, setThinkingPhase] = useState(false);
  const [thinkingMsgIndex, setThinkingMsgIndex] = useState(0);
  const fileInputRef = useRef(null);
  const thinkingIntervalRef = useRef(null);

  const days = ["All", "Day 1", "Day 2–4", "Daily", "Weekly"];
  const filtered = activeDay === "All" ? careSteps : careSteps.filter(s => s.day === activeDay);

  const hasFetched = useRef(false);

  // Rotate thinking messages every 2.5 seconds
  useEffect(() => {
    if (thinkingPhase) {
      setThinkingMsgIndex(0);
      thinkingIntervalRef.current = setInterval(() => {
        setThinkingMsgIndex(prev => (prev + 1) % HAIRCARE_THINKING_MESSAGES.length);
      }, 2500);
    } else {
      if (thinkingIntervalRef.current) {
        clearInterval(thinkingIntervalRef.current);
        thinkingIntervalRef.current = null;
      }
    }
    return () => {
      if (thinkingIntervalRef.current) {
        clearInterval(thinkingIntervalRef.current);
      }
    };
  }, [thinkingPhase]);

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

    // IMPORTANT: Set hasFetched BEFORE photoReady to prevent the useEffect
    // from racing the stream and resetting the view when DB is still empty
    hasFetched.current = true;
    setUploading(true);
    setUploadError(null);
    setStreamDone(false);
    setThinkingPhase(true);
    setHealthMetrics([]);
    setCareSteps([]);
    setProducts([]);
    setPhotoReady(true); // Transition view immediately

    let accumulatedText = "";
    let contentStarted = false;

    try {
      await apiStreamAnalyzeHair(file, {
        onThinking: () => {
          // Keep thinking phase active — messages rotate via the interval
          if (!thinkingPhase) setThinkingPhase(true);
        },
        onContent: (token) => {
          // First content token means thinking is over
          if (!contentStarted) {
            contentStarted = true;
            setThinkingPhase(false);
          }

          accumulatedText += token;

          // Check for "error": "not_hair"
          if (accumulatedText.includes('"error"')) {
            const errMatch = accumulatedText.match(/"error"\s*:\s*"([^"]+)"/);
            if (errMatch && errMatch[1] === "not_hair") {
              setUploadError("This doesn't look like a clear photo of your hair. Please upload a clear photo of your scalp or strands so we can measure your Hair Health Index.");
              setPhotoReady(false);
              setUploading(false);
              return;
            }
          }

          // Extract health_metrics
          const metrics = extractCompletedObjects(accumulatedText, "health_metrics");
          if (metrics.length > 0) {
            setHealthMetrics(metrics);
          }

          // Extract care steps
          const steps = extractCompletedObjects(accumulatedText, "care_steps");
          if (steps.length > 0) {
            setCareSteps(steps);
          }

          // Extract products
          const prods = extractCompletedObjects(accumulatedText, "products");
          if (prods.length > 0) {
            setProducts(prods);
          }

          // Update user data on the fly if metrics are complete
          if (metrics.length === 3 && setUserData) {
            setUserData(prev => ({ ...prev, lastHairAnalysis: metrics }));
          }
        },
        onError: (msg) => {
          setUploadError(msg || "Failed to analyze hair photo. Please try again.");
          setPhotoReady(false);
          setUploading(false);
          setStreamDone(true);
          setThinkingPhase(false);
        },
        onDone: () => {
          setUploading(false);
          setStreamDone(true);
          setThinkingPhase(false);
        }
      });
    } catch (err) {
      setUploadError("Failed to analyze hair photo. Please try again.");
      setPhotoReady(false);
      setUploading(false);
      setStreamDone(true);
      setThinkingPhase(false);
    }
  };

  const currentThinkMsg = HAIRCARE_THINKING_MESSAGES[thinkingMsgIndex];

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
              {uploading ? "AI Hair Analysis..." : "Upload Photo"}
            </button>
          </div>
        ) : (
          <>
            {/* ── Thinking Phase — Rotating engagement messages ── */}
            {uploading && thinkingPhase && (
              <div className="analysis-thinking-card fade-in">
                <div className="thinking-visual">
                  <div className="thinking-orb">
                    <div className="thinking-orb-inner" />
                  </div>
                  <div className="thinking-rings">
                    <div className="thinking-ring ring-1" />
                    <div className="thinking-ring ring-2" />
                    <div className="thinking-ring ring-3" />
                  </div>
                </div>
                <h4 className="thinking-title">AI Hair & Scalp Analysis</h4>
                <div className="thinking-message-wrap">
                  <p className="thinking-message" key={thinkingMsgIndex}>
                    <span className="thinking-icon">{currentThinkMsg.icon}</span>
                    {currentThinkMsg.text}
                  </p>
                </div>
                <div className="thinking-progress-bar">
                  <div className="thinking-progress-fill" />
                </div>
                <p className="thinking-subtext">
                  Step {thinkingMsgIndex + 1} of {HAIRCARE_THINKING_MESSAGES.length}
                </p>
              </div>
            )}

            {/* ── Content streaming phase — show spinner without rotating messages ── */}
            {uploading && !thinkingPhase && (
              <div className="streaming-status-card fade-in">
                <div className="streaming-spinner"></div>
                <div className="streaming-status-text">
                  <h4>Generating Your Protocol</h4>
                  <p>Building your personalized care schedule and product recommendations…</p>
                </div>
              </div>
            )}

            {loading && <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>Generating your personalized haircare routine…</p>}

            {!loading && !uploading && streamDone && careSteps.length === 0 && products.length === 0 && healthMetrics.length === 0 && (
              <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>No data available right now. Please try again later.</p>
            )}

        {!uploading && healthMetrics.length === 0 ? (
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
              {uploading ? "AI Hair Analysis..." : (uploadError ? "Upload Again" : "Upload Hair Photo")}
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
            {healthMetrics.length > 0 ? (
              <div className="metrics-row">
                {healthMetrics.map((m, i) => (
                  <div className="metric-item fade-in-item" key={i} style={{ animationDelay: `${i * 0.12}s` }}>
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
            ) : (
              <p style={{ fontStyle: "italic", color: "#a39b95", fontSize: "0.85rem", margin: "10px 0" }}>Analyzing health metrics...</p>
            )}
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
                <div className="routine-item fade-in-item" key={i} style={{ animationDelay: `${i * 0.08}s` }}>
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
                <div className="product-card fade-in-item" key={i} style={{ animationDelay: `${i * 0.08}s` }}>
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
