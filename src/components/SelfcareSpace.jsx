import React, { useState, useEffect, useRef } from 'react';
import './SpaceShared.css';
import { apiHabitCheckin, apiGetTodayHabit, apiGetWellnessSpace } from '../api';

const moodOptions = [
  { emoji: "🌸", label: "Radiant" },
  { emoji: "😌", label: "Calm" },
  { emoji: "😐", label: "Neutral" },
  { emoji: "😔", label: "Low" },
  { emoji: "😤", label: "Stressed" },
];

const habitItems = [
  { key: "cleansed_face", label: "Cleansed Face" },
  { key: "moisturized", label: "Moisturized" },
  { key: "applied_sunscreen", label: "Applied Sunscreen" },
  { key: "washed_hair", label: "Washed Hair" },
  { key: "drank_water", label: "Drank Water" },
  { key: "slept_enough", label: "Slept Enough" },
  { key: "exercised", label: "Exercised" },
];

function SelfcareSpace({ userData }) {
  const [selectedMood, setSelectedMood] = useState(null);
  const [activeTime, setActiveTime] = useState("All");
  const [habits, setHabits] = useState({
    cleansed_face: false, moisturized: false, applied_sunscreen: false,
    washed_hair: false, drank_water: false, slept_enough: false, exercised: false,
  });
  const [checkedIn, setCheckedIn] = useState(false);
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [checkinMsg, setCheckinMsg] = useState("");
  const [dailyScore, setDailyScore] = useState(null);
  const [ritualsData, setRitualsData] = useState([]);
  const [quoteData, setQuoteData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [moodTexts, setMoodTexts] = useState([
    "Wonderful. Keep nourishing that bright energy today.",
    "A steady baseline is a beautiful foundation. Stay rooted.",
    "It is a good day to look inward. Honor your quiet thoughts.",
    "It is okay to rest. Be gentle with yourself today.",
    "Breathe through the noise. Let your rituals ground you."
  ]);

  const times = ["All", "Morning", "Afternoon", "Evening"];
  const filtered = activeTime === "All" ? ritualsData : ritualsData.filter(r => r.time === activeTime);
  const todayQuote = quoteData.length > 0 ? quoteData[new Date().getDay() % quoteData.length] : "";

  const hasFetched = useRef(false);

  // Fetch AI space data
  useEffect(() => {
    if (hasFetched.current) return;
    hasFetched.current = true;

    const fetchSpace = async () => {
      setLoading(true);
      try {
        const data = await apiGetWellnessSpace();
        if (data.rituals && Array.isArray(data.rituals)) {
          setRitualsData(data.rituals);
        }
        if (data.quotes && Array.isArray(data.quotes) && data.quotes.length > 0) {
          setQuoteData(data.quotes);
        }
        if (data.mood_texts && Array.isArray(data.mood_texts) && data.mood_texts.length >= 5) {
          setMoodTexts(data.mood_texts);
        }
      } catch (err) {
        console.error("Failed to load wellness space data:", err);
      }
      setLoading(false);
    };
    fetchSpace();
  }, []);

  // Check if already checked in today
  useEffect(() => {
    const checkToday = async () => {
      try {
        const log = await apiGetTodayHabit();
        if (log) {
          setCheckedIn(true);
          setDailyScore(log.daily_score);
          setHabits({
            cleansed_face: log.cleansed_face,
            moisturized: log.moisturized,
            applied_sunscreen: log.applied_sunscreen,
            washed_hair: log.washed_hair,
            drank_water: log.drank_water,
            slept_enough: log.slept_enough,
            exercised: log.exercised,
          });
        }
      } catch { /* no checkin yet — that's fine */ }
    };
    checkToday();
  }, []);

  const toggleHabit = (key) => {
    if (checkedIn) return;
    setHabits(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleCheckin = async () => {
    setCheckinLoading(true);
    setCheckinMsg("");
    try {
      const result = await apiHabitCheckin(habits);
      setCheckedIn(true);
      setDailyScore(result.daily_score);
      setCheckinMsg("✓ Check-in saved!");
      setTimeout(() => setCheckinMsg(""), 3000);
    } catch (err) {
      setCheckinMsg(err.message || "Check-in failed. Try again.");
      setTimeout(() => setCheckinMsg(""), 4000);
    }
    setCheckinLoading(false);
  };

  return (
    <div className="space-wrapper">
      <div className="space-hero wellness-hero">
        <div className="space-hero-text">
          <span className="space-tag">Wellness</span>
          <h2>Mind & Body Rituals</h2>
          <p>Daily micro-practices that restore calm, build resilience, and elevate your wellbeing.</p>
        </div>
      </div>

      <div className="space-body">
        {loading && <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>Generating your personalized rituals…</p>}
        <div className="mood-section">
          <h3 className="section-title" style={{ marginBottom: "20px" }}>How are you feeling today?</h3>
          <div className="mood-row">
            {moodOptions.map((m, i) => (
              <button
                key={i}
                className={`mood-btn${selectedMood === i ? " selected" : ""}`}
                onClick={() => setSelectedMood(i)}
              >
                <span className="mood-emoji">{m.emoji}</span>
                <span className="mood-label">{m.label}</span>
              </button>
            ))}
          </div>
          {selectedMood !== null && (
            <p className="mood-response fade-in">
              {moodTexts[selectedMood]}
            </p>
          )}
        </div>

        {/* Daily Habit Check-in */}
        <div style={{ margin: "36px 0", padding: "28px", background: "var(--paper-dark, #f5f0ec)", borderRadius: "22px", border: "1px solid var(--border, #e8e3df)" }}>
          <h3 className="section-title" style={{ marginBottom: 16 }}>
            Daily Check-in {checkedIn && <span style={{ fontSize: "0.75rem", color: "#8fba8f", marginLeft: 8 }}>✓ Completed</span>}
          </h3>
          {dailyScore !== null && (
            <p style={{ fontFamily: "'Playfair Display', serif", fontSize: "0.85rem", color: "#3d3532", marginBottom: 16 }}>
              Today's score: <strong>{dailyScore}</strong>/100
            </p>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 20 }}>
            {habitItems.map(h => (
              <button
                key={h.key}
                onClick={() => toggleHabit(h.key)}
                style={{
                  padding: "9px 18px",
                  borderRadius: "40px",
                  border: habits[h.key] ? "1px solid #3d3532" : "1px solid #e8e3df",
                  background: habits[h.key] ? "#3d3532" : "white",
                  color: habits[h.key] ? "white" : "#726861",
                  fontFamily: "'Playfair Display', serif",
                  fontSize: "0.82rem",
                  cursor: checkedIn ? "default" : "pointer",
                  opacity: checkedIn ? 0.7 : 1,
                  transition: "all 0.25s ease",
                }}
              >
                {habits[h.key] ? "✓ " : ""}{h.label}
              </button>
            ))}
          </div>
          {!checkedIn && (
            <button
              onClick={handleCheckin}
              disabled={checkinLoading}
              style={{
                padding: "12px 32px",
                borderRadius: "40px",
                border: "none",
                background: "#3d3532",
                color: "white",
                fontFamily: "'Playfair Display', serif",
                fontSize: "0.9rem",
                cursor: "pointer",
                transition: "all 0.25s ease",
              }}
            >
              {checkinLoading ? "Saving…" : "Save Check-in"}
            </button>
          )}
          {checkinMsg && (
            <p style={{ fontFamily: "'Playfair Display', serif", fontSize: "0.82rem", color: checkinMsg.startsWith("✓") ? "#6a9a6a" : "#9a4040", marginTop: 12 }}>
              {checkinMsg}
            </p>
          )}
        </div>

        {!loading && ritualsData.length === 0 && quoteData.length === 0 && (
          <p style={{ textAlign: "center", color: "#a39b95", fontStyle: "italic", margin: "20px 0" }}>No wellness data available right now. Please try again later.</p>
        )}

        {quoteData.length > 0 && (
          <div className="daily-quote">
            <span className="quote-mark">"</span>
            <p>{todayQuote}</p>
          </div>
        )}

        {ritualsData.length > 0 && (
          <>
            <div className="section-row" style={{ marginTop: "44px" }}>
              <h3 className="section-title">Daily Rituals</h3>
              <div className="filter-tabs">
                {times.map(t => (
                  <button key={t} className={`filter-tab${activeTime === t ? " active" : ""}`} onClick={() => setActiveTime(t)}>{t}</button>
                ))}
              </div>
            </div>

            <div className="ritual-grid">
              {filtered.map((item, i) => (
                <div className="ritual-card" key={i}>
                  <div className="ritual-icon">{item.icon}</div>
                  <div className="ritual-info">
                    <div className="ritual-name-row">
                      <span className="ritual-name">{item.name}</span>
                      <span className="ritual-duration">{item.duration}</span>
                    </div>
                    <p className="ritual-desc">{item.desc}</p>
                    <span className="ritual-time-badge">{item.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default SelfcareSpace;
