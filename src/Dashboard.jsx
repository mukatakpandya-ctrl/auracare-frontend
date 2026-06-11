import React, { useState, useEffect, useMemo } from "react";
import SkincareSpace from "./components/SkincareSpace";
import HaircareSpace from "./components/HaircareSpace";
import SelfcareSpace from "./components/SelfcareSpace";
import ProfilePage from "./components/ProfilePage";
import AuraAssistant from "./components/AuraAssistant";
import { apiGetWeather, apiGetHabitSummary, apiGetDailyInsight } from "./api";

const avatarColors = [
  "#c9a97a", "#a0856c", "#8c7b6e", "#b8a99a",
  "#9e8877", "#c4a882", "#7a6a60", "#d4b896"
];

function getAvatarColor(name) {
  if (!name) return "#b8a99a";
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return avatarColors[Math.abs(hash) % avatarColors.length];
}

// ── Base discipline data ───────────────────────────────────────────────────
const BASE_DISCIPLINES = [
  {
    id: "skincare",
    label: "Skincare",
    sub: "Personalized glow rituals for your skin type.",
    img: "skincare.jpeg",
    imgPosition: "center center",
    linkedGoals: ["Reduce Acne", "Glowing Skin"]
  },
  {
    id: "haircare",
    label: "Haircare",
    sub: "Scalp & strand recovery protocols.",
    img: "haircare.jpeg",
    imgPosition: "center center",
    linkedGoals: ["Healthy Hair"]
  },
  {
    id: "wellness",
    label: "Wellness",
    sub: "Mind & body restoration rituals.",
    img: "welness.jpeg",
    imgPosition: "center 80%",
    linkedGoals: ["Stress Relief"]
  }
];

function getPrioritizedDisciplines(userData, isLoggedIn) {
  if (!isLoggedIn || !userData?.goals || userData.goals.length === 0) {
    return BASE_DISCIPLINES;
  }

  const matches = BASE_DISCIPLINES.filter(d =>
    d.linkedGoals.some(g => userData.goals.includes(g))
  );

  if (matches.length === 0) {
    return BASE_DISCIPLINES;
  }

  const winner = matches.length === 1
    ? matches[0]
    : matches[Math.floor(Math.random() * matches.length)];

  const others = BASE_DISCIPLINES.filter(d => d.id !== winner.id);
  return [winner, ...others];
}

function Dashboard({ userData, setUserData, reviews, onNewReview, onLogout, avatarColor, onBackToHome }) {
  const [activeTab, setActiveTab] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showLocationPopup, setShowLocationPopup] = useState(false);

  // Live data from backend
  const [weather, setWeather] = useState(null);
  const [habitSummary, setHabitSummary] = useState(null);

  const [insight, setInsight] = useState("True wellness is quiet harmony.");

  useEffect(() => {
    let mounted = true;
    apiGetDailyInsight()
      .then(data => {
        if (mounted && data && data.insight) {
          setInsight(data.insight);
        }
      })
      .catch(err => console.error("Failed to load insight:", err));
    return () => { mounted = false; };
  }, []);

  const disciplines = useMemo(
    () => getPrioritizedDisciplines(userData, true),
    [userData]
  );

  const fetchWeatherWithCity = async () => {
    try {
      const w = await apiGetWeather();
      setWeather(w);
    } catch { /* use defaults */ }
  };

  const fetchWeatherWithLocation = () => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const w = await apiGetWeather(null, pos.coords.latitude, pos.coords.longitude);
          setWeather(w);
        } catch { fetchWeatherWithCity(); }
      },
      () => fetchWeatherWithCity()
    );
  };

  // Fetch weather + habits on mount
  useEffect(() => {
    const fetchDashboardData = async () => {
      // Check if user already made a choice in our custom popup
      const appStatus = localStorage.getItem("auracare_location_status");

      if (appStatus === "denied") {
        // User declined in our popup — use city-based weather
        fetchWeatherWithCity();
      } else if (appStatus === "granted") {
        // User previously accepted — go straight to geolocation (browser remembers its own permission)
        fetchWeatherWithLocation();
      } else {
        // No choice recorded yet — check browser permission state
        try {
          const perm = await navigator.permissions.query({ name: 'geolocation' });
          if (perm.state === 'granted') {
            // Browser already granted — skip our popup, fetch directly
            localStorage.setItem("auracare_location_status", "granted");
            fetchWeatherWithLocation();
          } else if (perm.state === 'denied') {
            // Browser denied — skip our popup, use city
            localStorage.setItem("auracare_location_status", "denied");
            fetchWeatherWithCity();
          } else {
            // Browser is in 'prompt' state — show our custom popup first
            setShowLocationPopup(true);
          }
        } catch (e) {
          // Permissions API not supported — show our custom popup
          setShowLocationPopup(true);
        }
      }

      try {
        const h = await apiGetHabitSummary();
        setHabitSummary(h);
      } catch { /* use defaults */ }
    };
    fetchDashboardData();
  }, []);

  // Refresh habits when a space is closed
  useEffect(() => {
    if (!activeTab) {
      const refreshHabits = async () => {
        try {
          const h = await apiGetHabitSummary();
          setHabitSummary(h);
        } catch { /* use defaults */ }
      };
      refreshHabits();
    }
  }, [activeTab]);

  const currentHour = new Date().getHours();
  let greeting = "Good evening";
  if (currentHour < 12) greeting = "Good morning";
  else if (currentHour < 18) greeting = "Good afternoon";

  // Derived display values
  const uvIndex = weather?.uv_index != null ? Math.round(weather.uv_index) : null;
  const tempC = weather?.temp_c != null ? Math.round(weather.temp_c) : null;
  const cityName = weather?.city || userData?.locationCity || "your city";
  const streakDays = habitSummary?.current_streak ?? 0;
  const streakTotal = Math.max(streakDays, 7);

  return (
    <div className="dashboard-root">
      <div className="app-container">
        {/* ── Top Bar ───────────────── */}
        <div className="top-bar">
          <div className="brand-name-wrap" onClick={onBackToHome} style={{ cursor: "pointer" }}>
            <img
              src="/logo.png"
              alt="AuraCare"
              style={{
                width: "64px",
                height: "64px",
                objectFit: "contain",
                verticalAlign: "middle",
                mixBlendMode: "multiply",
                flexShrink: 0,
              }}
            />
            <span className="nav-italiana-logo">
              auracare
            </span>
          </div>
          <div className="top-bar-right">
            <div
              className="profile-circle"
              onClick={() => setProfileOpen(true)}
              title={`${userData.username || "Profile"}`}
              style={
                userData.profilePhoto
                  ? {
                      cursor: "pointer",
                      border: `2px solid ${avatarColor}66`,
                      boxShadow: "0 2px 10px rgba(61,53,50,0.18)",
                      overflow: "hidden",
                      padding: 0,
                    }
                  : {
                      background: `linear-gradient(135deg, ${avatarColor}, ${avatarColor}cc)`,
                      cursor: "pointer",
                      fontFamily: "'Cormorant Garamond', Georgia, serif",
                      fontSize: "17px",
                      fontWeight: "500",
                      color: "white",
                      border: `2px solid ${avatarColor}66`,
                      boxShadow: "0 2px 10px rgba(61,53,50,0.18)",
                      transition: "transform 0.2s ease, box-shadow 0.2s ease",
                      userSelect: "none",
                    }
              }
              onMouseEnter={e => {
                e.currentTarget.style.transform = "scale(1.08)";
                e.currentTarget.style.boxShadow = "0 4px 18px rgba(61,53,50,0.28)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = "scale(1)";
                e.currentTarget.style.boxShadow = "0 2px 10px rgba(61,53,50,0.18)";
              }}
            >
              {userData.profilePhoto ? (
                <img
                  src={userData.profilePhoto}
                  alt={userData.username || "Profile"}
                  style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%", display: "block" }}
                />
              ) : (
                userData.username
                  ? userData.username.charAt(0).toUpperCase()
                  : "✦"
              )}
            </div>
          </div>
        </div>

        <header className="dash-header">
          <div className="dash-header-eyebrow">Wellness Dashboard</div>
          <h1>{greeting}, {userData.username || "there"}.</h1>
          <p>Your wellness ecosystem is synchronized.</p>
        </header>

        <div className="stats-grid">
          <div className="card card-animate" style={{ animationDelay: "0.1s" }}>
            <h4>Atmospheric</h4>
            <h3>{uvIndex != null ? `UV Index: ${uvIndex}` : "Loading…"}</h3>
            <h3 style={{ fontSize: '1.2rem', marginTop: '6px' }}>
              {tempC != null ? `${tempC}°C · ${cityName}` : "Fetching weather…"}
            </h3>
            <span className="card-hint">
              {uvIndex != null
                ? uvIndex <= 2 ? "Low · Enjoy the outdoors" : uvIndex <= 5 ? "Moderate · Reapply SPF every 3h" : "High · Stay shaded, SPF essential"
                : "Weather data loading…"}
            </span>
          </div>

          <div className="card card-animate" style={{ animationDelay: "0.2s" }}>
            <h4>Consistency</h4>
            <h3>{streakDays} Day{streakDays !== 1 ? "s" : ""}</h3>
            <div className="streak-dots">
              {Array.from({ length: streakTotal }).map((_, i) => (
                <div key={i} className={`dot${i < streakDays ? " filled" : ""}`} />
              ))}
            </div>
            <p style={{ marginTop: '12px', fontSize: '0.75rem', color: '#a39b95', fontStyle: 'italic', fontFamily: "'Playfair Display', serif", lineHeight: 1.4 }}>
              Check-in via the Wellness section to maintain your streak.
            </p>
          </div>

          <div className="card quote-card card-animate" style={{ animationDelay: "0.3s" }}>
            <h4>Daily Insight</h4>
            <h3>"{insight}"</h3>
          </div>
        </div>

        {/* ── Bento Curated Section ── */}
        <div className="recommend-section">
          <div className="section-header-row">
            <h2>Curated for You</h2>
            <span className="section-count">03 disciplines</span>
          </div>

          <div className="bento-grid">
            {disciplines.map((item, i) => (
              <div
                key={item.id}
                className="bento-card card-animate"
                style={{ animationDelay: `${0.2 * (i + 1)}s` }}
                onClick={() => setActiveTab(item.id)}
              >
                <img
                  src={item.img}
                  alt={item.label}
                  loading="lazy"
                  style={{ objectPosition: item.imgPosition }}
                />
                <div className="bento-overlay">
                  <div className="bento-content">
                    <span className="bento-tag">{item.label}</span>
                    <h3>{item.label}</h3>
                    <p>{item.sub}</p>
                    <span className="bento-arrow">
                      Explore <span className="arrow-icon">→</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Footer ─────────────────── */}
        <footer className="footer">
          <div className="footer-left">
            <div className="footer-brand">
              <img
                src="/logo.png"
                alt="AuraCare"
                style={{
                  width: "50px",
                  height: "50px",
                  objectFit: "contain",
                  verticalAlign: "middle",
                  mixBlendMode: "multiply",
                  flexShrink: 0,
                }}
              />
              <span className="footer-italiana-logo">auracare</span>
            </div>
            <p>Personalized wellness ecosystem designed for mindful living.</p>
          </div>
          <div className="footer-links">
            <div>
              <h4>Explore</h4>
              <p onClick={() => setActiveTab("skincare")}>Skincare</p>
              <p onClick={() => setActiveTab("haircare")}>Haircare</p>
              <p onClick={() => setActiveTab("wellness")}>Wellness</p>
            </div>
            <div>
              <h4>Company</h4>
              <p>About</p>
              <p>Contact</p>
              <p>Privacy</p>
            </div>
          </div>
        </footer>
      </div>

      {activeTab && (
        <div className="popup-overlay" onClick={() => setActiveTab("")}>
          <div className="popup-content" onClick={e => e.stopPropagation()}>
            <button className="popup-close" onClick={() => setActiveTab("")}>✕</button>
            {activeTab === "skincare" && <SkincareSpace userData={userData} setUserData={setUserData} />}
            {activeTab === "haircare" && <HaircareSpace userData={userData} setUserData={setUserData} />}
            {activeTab === "wellness" && <SelfcareSpace userData={userData} />}
          </div>
        </div>
      )}

      {profileOpen && (
        <ProfilePage
          userData={userData}
          onClose={() => setProfileOpen(false)}
          onSave={(updated) => {
            setUserData(updated);
            setProfileOpen(false);
          }}
          onLogout={onLogout}
        />
      )}

      {showLocationPopup && (
        <div className="popup-overlay" style={{ zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(30,22,19,0.4)', backdropFilter: 'blur(8px)' }}>
          <div className="popup-content" style={{ 
            maxWidth: '420px', 
            textAlign: 'center', 
            padding: '48px 40px', 
            background: '#fcfaf7', 
            borderRadius: '24px', 
            boxShadow: '0 20px 60px rgba(61,53,50,0.15)',
            border: '1px solid #e8e3df'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', marginBottom: '24px' }}>
              <img
                src="/logo.png"
                alt="AuraCare"
                style={{
                  width: "52px",
                  height: "52px",
                  objectFit: "contain",
                  mixBlendMode: "multiply",
                  display: "block"
                }}
              />
              <span className="nav-italiana-logo" style={{ fontSize: '2.8rem', cursor: 'default', lineHeight: 1 }}>
                auracare
              </span>
            </div>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: '1.6rem', color: '#3d3532', marginBottom: '12px', fontWeight: 400, letterSpacing: '0.5px' }}>
              Precision Wellness
            </h2>
            <p style={{ color: '#726861', fontSize: '0.95rem', lineHeight: 1.6, marginBottom: '40px', fontWeight: 300, fontFamily: "'Playfair Display', serif" }}>
              AuraCare uses your location for hyper-personalized environmental insights—including real-time UV index and atmospheric data. Your browser will ask you to confirm.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button 
                onClick={() => {
                  localStorage.setItem("auracare_location_status", "granted");
                  setShowLocationPopup(false);
                  fetchWeatherWithLocation();
                }}
                style={{ 
                  background: '#3d3532', color: '#fcfaf7', border: 'none', 
                  padding: '14px 28px', fontSize: '1rem', borderRadius: '40px', 
                  cursor: 'pointer', fontFamily: "'Playfair Display', serif", letterSpacing: '0.5px',
                  transition: 'background 0.3s ease'
                }}
                onMouseOver={(e) => e.currentTarget.style.background = '#4b3d36'}
                onMouseOut={(e) => e.currentTarget.style.background = '#3d3532'}
              >
                Enable Location Access
              </button>
              <button 
                onClick={() => {
                  localStorage.setItem("auracare_location_status", "denied");
                  setShowLocationPopup(false);
                  fetchWeatherWithCity();
                }}
                style={{ 
                  background: 'transparent', color: '#726861', border: '1px solid transparent', 
                  padding: '14px 28px', fontSize: '0.9rem', borderRadius: '40px', 
                  cursor: 'pointer', fontFamily: "'Playfair Display', serif", letterSpacing: '0.5px',
                  textDecoration: 'underline', textUnderlineOffset: '4px',
                  transition: 'color 0.3s ease'
                }}
                onMouseOver={(e) => e.currentTarget.style.color = '#3d3532'}
                onMouseOut={(e) => e.currentTarget.style.color = '#726861'}
              >
                Not Now
              </button>
            </div>
          </div>
        </div>
      )}

      <AuraAssistant
        chatOpen={chatOpen}
        setChatOpen={setChatOpen}
        userData={userData}
      />

      {/* ── Inline styles ── */}
      <style>{`
        .nav-italiana-logo {
          cursor: pointer;
        }

        .section-header-row {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
          margin-bottom: 28px;
          gap: 16px;
          flex-wrap: wrap;
        }

        .section-header-row h2 {
          font-size: 1.6rem;
          font-weight: 400;
          color: #3d3532;
          margin: 0;
          font-family: 'Playfair Display', serif;
        }

        .section-count {
          font-size: 0.75rem;
          letter-spacing: 1.5px;
          text-transform: uppercase;
          color: #a39b95;
          font-family: 'Playfair Display', serif;
        }

        /* ── Bento Grid ── */
        .bento-grid {
          display: grid;
          grid-template-columns: 1.25fr 1fr;
          grid-template-rows: 1fr 1fr;
          gap: 20px;
          height: 520px;
        }

        .bento-card {
          position: relative;
          border-radius: 28px;
          overflow: hidden;
          cursor: pointer;
          transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1);
          box-shadow: 0 4px 24px rgba(61,53,50,0.08);
          border: 1px solid rgba(255,255,255,0.1);
        }

        .bento-card:nth-child(1) {
          grid-row: 1 / 3;
        }

        .bento-card:hover {
          transform: translateY(-8px) scale(1.02);
          box-shadow: 0 24px 48px rgba(61,53,50,0.18);
        }

        .bento-card img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.8s cubic-bezier(0.4, 0, 0.2, 1);
          display: block;
        }

        .bento-card:hover img {
          transform: scale(1.1);
        }

        .bento-overlay {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          padding: 36px;
          background: linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 50%, rgba(0,0,0,0) 100%);
        }

        .bento-content {
          position: relative;
          z-index: 2;
        }

        .bento-tag {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(255,255,255,0.12);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border: 1px solid rgba(255,255,255,0.2);
          padding: 7px 16px;
          border-radius: 40px;
          font-size: 0.68rem;
          letter-spacing: 2px;
          text-transform: uppercase;
          color: rgba(255,255,255,0.95);
          margin-bottom: 16px;
          width: fit-content;
          font-family: 'Playfair Display', serif;
        }

        .bento-content h3 {
          font-size: 1.9rem;
          font-weight: 400;
          color: white;
          margin: 0 0 10px 0;
          font-family: 'Playfair Display', serif;
          line-height: 1.2;
        }

        .bento-content p {
          font-size: 0.9rem;
          color: rgba(255,255,255,0.75);
          font-weight: 300;
          margin: 0 0 24px 0;
          line-height: 1.6;
          max-width: 280px;
        }

        .bento-arrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: white;
          font-size: 0.85rem;
          letter-spacing: 0.5px;
          font-family: 'Playfair Display', serif;
          transition: gap 0.3s ease;
        }

        .arrow-icon {
          transition: transform 0.3s ease;
          display: inline-block;
        }

        .bento-card:hover .bento-arrow {
          gap: 14px;
        }

        .bento-card:hover .arrow-icon {
          transform: translateX(4px);
        }

        @media (max-width: 768px) {
          .bento-grid {
            grid-template-columns: 1fr;
            grid-template-rows: auto;
            height: auto;
          }

          .bento-card:nth-child(1) {
            grid-row: auto;
            height: 340px;
          }

          .bento-card:nth-child(2),
          .bento-card:nth-child(3) {
            height: 220px;
          }

          .bento-overlay {
            padding: 28px;
          }

          .bento-content h3 {
            font-size: 1.5rem;
          }
        }

        .review-avatar-fallback {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'Playfair Display', serif;
          font-size: 17px;
          font-weight: 400;
          color: white;
          flex-shrink: 0;
        }
      `}</style>
    </div>
  );
}

export default Dashboard;