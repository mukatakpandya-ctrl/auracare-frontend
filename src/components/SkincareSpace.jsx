import React, { useState, useEffect, useRef } from 'react';
import './SpaceShared.css';
import { apiGetSkincareSpace, apiStreamAnalyzeSkin } from '../api';

// ── Rotating analysis messages shown while AI is thinking ────────────
const SKINCARE_THINKING_MESSAGES = [
  { icon: "🔬", text: "Scanning skin texture and tone…" },
  { icon: "🧬", text: "Mapping pore density and hydration levels…" },
  { icon: "🌡️", text: "Evaluating environmental exposure indicators…" },
  { icon: "💧", text: "Measuring moisture barrier integrity…" },
  { icon: "✨", text: "Detecting pigmentation and luminosity…" },
  { icon: "🧴", text: "Cross-referencing ingredient compatibility…" },
  { icon: "📊", text: "Building your personalized skin profile…" },
  { icon: "🎯", text: "Matching concerns to targeted treatments…" },
  { icon: "🌿", text: "Curating products for your skin type…" },
  { icon: "💎", text: "Finalizing your glow protocol…" },
];

// Helper to extract objects inside an array like "routine": [...]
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

// Helper to extract a single object like "analysis": {...}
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

function SkincareSpace({ userData, setUserData }) {
  const [activeFilter, setActiveFilter] = useState("All");
  const [routineSteps, setRoutineSteps] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [photoReady, setPhotoReady] = useState(!!userData?.lastSkinAnalysis);
  const [streamDone, setStreamDone] = useState(false);
  const [thinkingPhase, setThinkingPhase] = useState(false);
  const [thinkingMsgIndex, setThinkingMsgIndex] = useState(0);
  const fileInputRef = useRef(null);
  const thinkingIntervalRef = useRef(null);

  const filters = ["All", "AM", "PM"];
  const filtered = activeFilter === "All" ? routineSteps : routineSteps.filter(s => s.time === activeFilter);

  const hasFetched = useRef(false);

  // Rotate thinking messages every 2.5 seconds
  useEffect(() => {
    if (thinkingPhase) {
      setThinkingMsgIndex(0);
      thinkingIntervalRef.current = setInterval(() => {
        setThinkingMsgIndex(prev => (prev + 1) % SKINCARE_THINKING_MESSAGES.length);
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

    // IMPORTANT: Set hasFetched BEFORE photoReady to prevent the useEffect
    // from racing the stream and resetting the view when DB is still empty
    hasFetched.current = true;
    setUploading(true);
    setUploadError(null);
    setStreamDone(false);
    setThinkingPhase(true);
    setRoutineSteps([]);
    setProducts([]);
    setPhotoReady(true); // Transition view to the space immediately

    let accumulatedText = "";
    let contentStarted = false;

    try {
      await apiStreamAnalyzeSkin(file, {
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

          // Check for "error": "not_skin"
          if (accumulatedText.includes('"error"')) {
            const errMatch = accumulatedText.match(/"error"\s*:\s*"([^"]+)"/);
            if (errMatch && errMatch[1] === "not_skin") {
              setUploadError("This photo doesn't contain a clear view of your skin or face. Please upload a clear selfie.");
              setPhotoReady(false);
              setUploading(false);
              return;
            }
          }

          // Extract routine steps
          const steps = extractCompletedObjects(accumulatedText, "routine");
          if (steps.length > 0) {
            setRoutineSteps(steps);
          }

          // Extract products
          const prods = extractCompletedObjects(accumulatedText, "products");
          if (prods.length > 0) {
            setProducts(prods);
          }

          // Extract analysis
          const analysis = extractCompletedObject(accumulatedText, "analysis");
          if (analysis && setUserData) {
            setUserData(prev => ({ ...prev, lastSkinAnalysis: analysis }));
          }
        },
        onError: (msg) => {
          setUploadError(msg || "Failed to analyze skin photo. Please try again.");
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
      setUploadError("Failed to analyze skin photo. Please try again.");
      setPhotoReady(false);
      setUploading(false);
      setStreamDone(true);
      setThinkingPhase(false);
    }
  };

  const currentThinkMsg = SKINCARE_THINKING_MESSAGES[thinkingMsgIndex];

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
              {uploading ? "AI Skin Analysis..." : "Upload Selfie"}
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
                <h4 className="thinking-title">AI Skin Analysis</h4>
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
                  Step {thinkingMsgIndex + 1} of {SKINCARE_THINKING_MESSAGES.length}
                </p>
              </div>
            )}

            {/* ── Content streaming phase — show spinner without rotating messages ── */}
            {uploading && !thinkingPhase && (
              <div className="streaming-status-card fade-in">
                <div className="streaming-spinner"></div>
                <div className="streaming-status-text">
                  <h4>Generating Your Protocol</h4>
                  <p>Building your personalized routine and product recommendations…</p>
                </div>
              </div>
            )}

            {loading && <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>Generating your personalized routine…</p>}

            {!loading && !uploading && streamDone && routineSteps.length === 0 && products.length === 0 && (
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
                <div className="routine-item fade-in-item" key={item.step || i} style={{ animationDelay: `${i * 0.08}s` }}>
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

export default SkincareSpace;
