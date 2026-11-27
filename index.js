(() => {
  if (window.__TRADE_LENS_JS_BOT__) {
    alert("Trade Lens বট আগেই চালু আছে!");
    return;
  }
  window.__TRADE_LENS_JS_BOT__ = true;

  const PASS_KEY = "12345678910111213141516171820";
  const LS_PASS = "tl_passkey_unlocked";

  // চাইলে এখানে নিজের কোনো ইমেজ URL বসাতে পারেন; ফাঁকা রাখলে নিয়ন TRADE LENS লোগো দেখাবে
  const CUSTOM_LOGO_URL = "";

  const DEFAULT_TRADE_LENS_LOGO =
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
        <defs>
          <radialGradient id="bgGrad" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stop-color="#062c38"/>
            <stop offset="75%" stop-color="#030912"/>
            <stop offset="100%" stop-color="#010409"/>
          </radialGradient>
          <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur"/>
            <feMerge>
              <feMergeNode in="blur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        <circle cx="120" cy="120" r="114" fill="url(#bgGrad)" stroke="#00f0ff" stroke-width="5" filter="url(#glow)"/>
        <circle cx="120" cy="120" r="105" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.85"/>
        <text x="120" y="64" text-anchor="middle" fill="#67e8f9" font-family="Arial, sans-serif" font-weight="900" font-style="italic" font-size="30" letter-spacing="2" filter="url(#glow)">TRADE</text>
        <g fill="#00e5ff" filter="url(#glow)">
          <rect x="64" y="102" width="12" height="32" rx="2"/>
          <rect x="69" y="88" width="2" height="58"/>
          <rect x="88" y="94" width="12" height="42" rx="2"/>
          <rect x="93" y="82" width="2" height="62"/>
          <rect x="114" y="82" width="14" height="56" rx="2"/>
          <rect x="120" y="70" width="2" height="78"/>
          <rect x="140" y="96" width="12" height="38" rx="2"/>
          <rect x="145" y="84" width="2" height="58"/>
          <rect x="164" y="104" width="12" height="28" rx="2"/>
          <rect x="169" y="92" width="2" height="50"/>
        </g>
        <line x1="34" y1="168" x2="72" y2="168" stroke="#00f0ff" stroke-width="3.5" stroke-linecap="round"/>
        <line x1="168" y1="168" x2="206" y2="168" stroke="#00f0ff" stroke-width="3.5" stroke-linecap="round"/>
        <text x="120" y="177" text-anchor="middle" fill="#7dd3fc" font-family="Arial, sans-serif" font-weight="900" font-style="italic" font-size="28" letter-spacing="2" filter="url(#glow)">LENS</text>
        <text x="120" y="198" text-anchor="middle" fill="#e0f2fe" font-family="Arial, sans-serif" font-weight="800" font-size="13" letter-spacing="3">ADMIN'S</text>
      </svg>
    `);

  const LOGO_SRC = CUSTOM_LOGO_URL.trim() || DEFAULT_TRADE_LENS_LOGO;

  let isUnlocked = localStorage.getItem(LS_PASS) === "true";
  let autoClickEnabled = true;
  let isExpanded = !isUnlocked;
  let selectedTimeframe = "30s";
  let selectedTradeCount = 1;
  let currentStep = !isUnlocked ? "PASS" : "TIMEFRAME"; // PASS | TIMEFRAME | COUNT | SCANNING
  let isScanning = false;

  // --- Bengali Voice (TTS) ---
  function speakBn(text) {
    try {
      if (!("speechSynthesis" in window) || !text) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "bn-BD";
      u.rate = 1.0;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  // --- Find Buy (UP/CALL) & Sell (DOWN/PUT) Buttons ---
  function findTradeButtons() {
    const selectors = [
      "button",
      '[role="button"]',
      ".deal-buttons__button",
      ".section-deal__button",
      '[class*="button-call"]',
      '[class*="button-put"]',
      '[class*="call"]',
      '[class*="put"]',
      '[class*="buy"]',
      '[class*="sell"]'
    ].join(",");

    const candidates = [...document.querySelectorAll(selectors)];
    let buyBtn = null;
    let sellBtn = null;

    for (const el of candidates) {
      if (el.closest("#tl-bot-root")) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 28 || r.height < 22 || r.bottom < 0 || r.top > window.innerHeight) continue;

      const txt = (el.innerText || el.textContent || "").trim().toLowerCase();
      const cls = (el.className || "").toString().toLowerCase();
      const aria = (el.getAttribute("aria-label") || "").toLowerCase();
      const bg = (window.getComputedStyle(el).backgroundColor || "").toLowerCase();

      const isGreen =
        bg.includes("15, 175, 89") ||
        bg.includes("16, 185, 129") ||
        bg.includes("0, 128, 0") ||
        cls.includes("green") ||
        cls.includes("success");

      const isRed =
        bg.includes("219, 70, 53") ||
        bg.includes("239, 68, 68") ||
        bg.includes("255, 0, 0") ||
        cls.includes("red") ||
        cls.includes("danger");

      if (
        !buyBtn &&
        (/\b(up|buy|call|higher)\b/.test(txt) ||
          cls.includes("call") ||
          cls.includes("buy") ||
          aria.includes("up") ||
          aria.includes("call") ||
          isGreen)
      ) {
        buyBtn = el;
      } else if (
        !sellBtn &&
        (/\b(down|sell|put|lower)\b/.test(txt) ||
          cls.includes("put") ||
          cls.includes("sell") ||
          aria.includes("down") ||
          aria.includes("put") ||
          isRed)
      ) {
        sellBtn = el;
      }
    }
    return { buyBtn, sellBtn };
  }

  // --- Click Trade Button N Times ---
  function clickTradeButton(isUp, count) {
    const { buyBtn, sellBtn } = findTradeButtons();
    const target = isUp ? buyBtn : sellBtn;
    if (!target) {
      speakBn(isUp ? "আপ বা বাই বাটন পাওয়া যায়নি।" : "ডাউন বা সেল বাটন পাওয়া যায়নি।");
      return 0;
    }

    let clicked = 0;
    for (let i = 0; i < count; i++) {
      setTimeout(() => {
        const rect = target.getBoundingClientRect();
        const clientX = rect.left + rect.width / 2;
        const clientY = rect.top + rect.height / 2;
        const opts = {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX,
          clientY
        };
        try {
          target.dispatchEvent(new PointerEvent("pointerdown", opts));
          target.dispatchEvent(new MouseEvent("mousedown", opts));
          target.click();
          target.dispatchEvent(new MouseEvent("mouseup", opts));
          target.dispatchEvent(new PointerEvent("pointerup", opts));
        } catch (_) {
          target.click();
        }
      }, i * 260);
      clicked++;
    }
    return clicked;
  }

  // --- Top-to-Bottom Laser Scan Overlay ---
  function runTopToBottomScan(durationMs = 1800) {
    return new Promise((resolve) => {
      const old = document.getElementById("tl-laser-scan");
      if (old) old.remove();

      const overlay = document.createElement("div");
      overlay.id = "tl-laser-scan";
      overlay.style.cssText =
        "position:fixed;inset:0;z-index:2147483645;pointer-events:none;background:rgba(0,229,255,0.05);overflow:hidden;";

      const beam = document.createElement("div");
      beam.style.cssText = `
        position:absolute;
        left:0;
        right:0;
        top:0%;
        height:5px;
        background:linear-gradient(90deg,transparent,#00e5ff,#a855f7,transparent);
        box-shadow:0 0 26px 8px rgba(0,229,255,0.85);
        animation:tlTopToBottom ${durationMs}ms linear forwards;
      `;

      overlay.appendChild(beam);
      document.body.appendChild(overlay);

      setTimeout(() => {
        if (overlay.parentNode) overlay.remove();
        resolve();
      }, durationMs);
    });
  }

  // --- Signal Popup (UP / DOWN) ---
  function showSignalPopup(isUp, count, tf) {
    const old = document.getElementById("tl-signal-popup");
    if (old) old.remove();

    const popup = document.createElement("div");
    popup.id = "tl-signal-popup";
    const grad = isUp
      ? "linear-gradient(135deg,#059669,#10b981)"
      : "linear-gradient(135deg,#b91c1c,#ef4444)";

    popup.style.cssText = `
      position:fixed;
      top:50%;
      left:50%;
      transform:translate(-50%,-50%);
      z-index:2147483647;
      width:220px;
      padding:18px 14px;
      border-radius:20px;
      background:${grad};
      border:2.5px solid #ffffff;
      box-shadow:0 14px 40px rgba(0,0,0,0.7);
      color:#fff;
      text-align:center;
      pointer-events:none;
    `;

    popup.innerHTML = `
      <div style="font-size:11px;font-weight:800;letter-spacing:0.6px;opacity:0.95;">SIGNAL GENERATED</div>
      <div style="font-size:32px;font-weight:900;margin:6px 0;">${isUp ? "▲ UP (BUY)" : "▼ DOWN (SELL)"}</div>
      <div style="font-size:12px;font-weight:800;">${tf} • ${count}টি ট্রেড অটো-ক্লিক</div>
    `;

    document.body.appendChild(popup);
    setTimeout(() => {
      if (popup.parentNode) popup.remove();
    }, 3200);
  }

  // --- Styles ---
  const style = document.createElement("style");
  style.textContent = `
    @keyframes tlTopToBottom {
      0% { top: 0%; }
      100% { top: 100%; }
    }
    @keyframes tlOrbFloatGlow {
      0%, 100% { box-shadow: 0 0 18px rgba(0,240,255,0.65); }
      50% { box-shadow: 0 0 28px rgba(56,189,248,0.95); }
    }
    #tl-bot-root * {
      box-sizing: border-box;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    }
  `;
  document.head.appendChild(style);

  // --- Floating Root Container ---
  const root = document.createElement("div");
  root.id = "tl-bot-root";
  root.style.cssText =
    "position:fixed;top:76px;left:14px;z-index:2147483646;user-select:none;touch-action:none;";
  document.body.appendChild(root);

  // --- Dragging Logic (Mouse + Touch) ---
  let isDragging = false;
  let hasMoved = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 14;
  let origTop = 76;

  function startDrag(clientX, clientY, target) {
    if (target.closest("input, button, select, textarea")) return;
    isDragging = true;
    hasMoved = false;
    startX = clientX;
    startY = clientY;
    const rect = root.getBoundingClientRect();
    origLeft = rect.left;
    origTop = rect.top;
  }

  function moveDrag(clientX, clientY) {
    if (!isDragging) return;
    const dx = clientX - startX;
    const dy = clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      hasMoved = true;
    }
    const maxLeft = Math.max(8, window.innerWidth - root.offsetWidth - 8);
    const maxTop = Math.max(8, window.innerHeight - root.offsetHeight - 8);
    root.style.left = Math.min(maxLeft, Math.max(8, origLeft + dx)) + "px";
    root.style.top = Math.min(maxTop, Math.max(8, origTop + dy)) + "px";
  }

  function endDrag() {
    if (!isDragging) return;
    isDragging = false;
    setTimeout(() => {
      hasMoved = false;
    }, 60);
  }

  root.addEventListener("mousedown", (e) => startDrag(e.clientX, e.clientY, e.target));
  window.addEventListener("mousemove", (e) => moveDrag(e.clientX, e.clientY));
  window.addEventListener("mouseup", endDrag);

  root.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length === 1) {
        startDrag(e.touches[0].clientX, e.touches[0].clientY, e.target);
      }
    },
    { passive: true }
  );

  window.addEventListener(
    "touchmove",
    (e) => {
      if (isDragging && e.touches.length === 1) {
        moveDrag(e.touches[0].clientX, e.touches[0].clientY);
      }
    },
    { passive: true }
  );

  window.addEventListener("touchend", endDrag);

  // --- Execute Scan -> Random UP/DOWN -> Auto Click ---
  async function triggerScanAndTrade(count) {
    if (isScanning) return;
    selectedTradeCount = Number(count) || 1;
    isScanning = true;
    currentStep = "SCANNING";
    renderUI();

    speakBn(`${selectedTimeframe} এবং ${selectedTradeCount}টি ট্রেড সিলেক্ট হয়েছে। স্ক্যানিং চলছে।`);
    await runTopToBottomScan(1800);

    const isUp = Math.random() >= 0.5;
    showSignalPopup(isUp, selectedTradeCount, selectedTimeframe);
    speakBn(
      isUp
        ? `আপ সিগন্যাল এসেছে, ${selectedTradeCount}টি বাই ক্লিক করা হচ্ছে।`
        : `ডাউন সিগন্যাল এসেছে, ${selectedTradeCount}টি সেল ক্লিক করা হচ্ছে।`
    );

    if (autoClickEnabled) {
      clickTradeButton(isUp, selectedTradeCount);
    }

    isScanning = false;
    currentStep = "TIMEFRAME";
    isExpanded = false;
    renderUI();
  }

  // --- Render UI ---
  function renderUI() {
    if (!isUnlocked) {
      root.innerHTML = `
        <div style="width:292px;background:linear-gradient(155deg,#071324,#060a14 60%,#0b1a2e);border:2px solid #00e5ff;border-radius:20px;padding:15px;color:#fff;box-shadow:0 14px 38px rgba(0,229,255,0.35);cursor:move;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:9px;">
              <img src="${LOGO_SRC}" alt="TRADE LENS" style="width:42px;height:42px;border-radius:50%;object-fit:cover;border:1.5px solid #00e5ff;box-shadow:0 0 12px rgba(0,229,255,0.5);" />
              <div>
                <div style="font-size:13px;font-weight:900;letter-spacing:0.4px;color:#e0f2fe;">TRADE LENS</div>
                <div style="font-size:10px;color:#67e8f9;font-weight:700;">PASS KEY VERIFICATION</div>
              </div>
            </div>
            <span style="font-size:10px;padding:3px 8px;border-radius:999px;background:rgba(239,68,68,0.2);border:1px solid #ef4444;color:#fca5a5;font-weight:800;">LOCKED</span>
          </div>

          <div style="background:rgba(255,255,255,0.04);border:1px solid rgba(103,232,249,0.25);border-radius:12px;padding:10px;margin-bottom:8px;">
            <div style="font-size:11.5px;font-weight:800;color:#e0f2fe;margin-bottom:6px;">পাস-কী (Pass Key) দিন:</div>
            <input id="tl-pass-input" type="password" inputmode="numeric" placeholder="পাস-কী লিখুন..." style="width:100%;padding:9px 10px;border-radius:9px;border:1.5px solid #0284c7;background:#050811;color:#fff;font-size:12px;font-weight:800;text-align:center;letter-spacing:1px;margin-bottom:8px;" />
            <button id="tl-pass-btn" style="width:100%;padding:10px;border:none;border-radius:10px;background:linear-gradient(90deg,#0284c7,#00e5ff);color:#03111a;font-weight:900;font-size:12px;cursor:pointer;box-shadow:0 4px 15px rgba(0,229,255,0.35);">🔓 আনলক করুন</button>
            <div id="tl-pass-msg" style="font-size:10.5px;color:#fda4af;text-align:center;margin-top:6px;font-weight:700;"></div>
          </div>
        </div>
      `;

      const passInput = root.querySelector("#tl-pass-input");
      const passBtn = root.querySelector("#tl-pass-btn");
      const passMsg = root.querySelector("#tl-pass-msg");

      const handleUnlock = () => {
        if ((passInput.value || "").trim() === PASS_KEY) {
          isUnlocked = true;
          localStorage.setItem(LS_PASS, "true");
          currentStep = "TIMEFRAME";
          isExpanded = true;
          speakBn("পাস-কী সঠিক হয়েছে। সিস্টেম আনলক হয়েছে।");
          renderUI();
        } else {
          passMsg.textContent = "❌ ভুল পাস-কী! আবার চেষ্টা করুন।";
          speakBn("ভুল পাস-কী। সঠিক পাস-কী দিন।");
        }
      };

      passBtn.onclick = handleUnlock;
      passInput.onkeydown = (e) => {
        if (e.key === "Enter") handleUnlock();
      };
      return;
    }

    if (!isExpanded) {
      root.innerHTML = `
        <div id="tl-orb" title="TRADE LENS (Drag to move)" style="width:76px;height:76px;border-radius:50%;cursor:grab;overflow:hidden;border:2.5px solid #00e5ff;animation:tlOrbFloatGlow 2.4s infinite;background:#030912;display:flex;align-items:center;justify-content:center;">
          <img src="${LOGO_SRC}" alt="TRADE LENS" draggable="false" style="width:100%;height:100%;object-fit:cover;pointer-events:none;" />
        </div>
      `;
      root.querySelector("#tl-orb").onclick = () => {
        if (hasMoved) return;
        currentStep = "TIMEFRAME";
        isExpanded = true;
        renderUI();
      };
      return;
    }

    let stepBody = "";
    if (currentStep === "SCANNING") {
      stepBody = `
        <div style="text-align:center;padding:14px 4px;">
          <div style="font-size:13.5px;font-weight:900;color:#22d3ee;">উপর থেকে নিচ স্ক্যানিং চলছে...</div>
          <div style="font-size:10.5px;color:#94a3b8;margin-top:4px;">সিগন্যাল জেনারেট হচ্ছে</div>
        </div>
      `;
    } else if (currentStep === "COUNT") {
      stepBody = `
        <div style="font-size:12px;font-weight:800;color:#c084fc;text-align:center;">কয়টি ট্রেড নিবেন? (${selectedTimeframe})</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:8px;">
          ${[1, 2, 3, 5]
            .map(
              (c) => `
            <button class="tl-cnt" data-c="${c}" style="padding:10px 0;border:1px solid #6d28d9;border-radius:9px;background:#1e1b4b;color:#f3e8ff;font-weight:900;font-size:12px;cursor:pointer;">${c}টি</button>
          `
            )
            .join("")}
        </div>
        <button id="tl-back" style="width:100%;margin-top:8px;padding:6px;border:none;border-radius:8px;background:#1e293b;color:#94a3b8;font-size:10.5px;font-weight:700;cursor:pointer;">← সময়সীমা পরিবর্তন</button>
      `;
    } else {
      stepBody = `
        <div style="font-size:12px;font-weight:800;color:#22d3ee;text-align:center;">সময়সীমা নির্বাচন করুন</div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;margin-top:8px;">
          ${["10s", "20s", "30s", "1m"]
            .map(
              (t) => `
            <button class="tl-tf" data-t="${t}" style="padding:9px 0;border:1px solid ${
                selectedTimeframe === t ? "#67e8f9" : "#334155"
              };border-radius:9px;background:${
                selectedTimeframe === t ? "#06b6d4" : "#1e293b"
              };color:${selectedTimeframe === t ? "#020617" : "#67e8f9"};font-weight:900;font-size:11.5px;cursor:pointer;">${t}</button>
          `
            )
            .join("")}
        </div>
      `;
    }

    root.innerHTML = `
      <div style="width:284px;background:rgba(10,14,26,0.97);border:1.5px solid #22d3ee;border-radius:16px;padding:11px;color:#fff;box-shadow:0 12px 32px rgba(0,0,0,0.68);cursor:move;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div style="display:flex;align-items:center;gap:7px;">
            <img src="${LOGO_SRC}" alt="TRADE LENS" style="width:26px;height:26px;border-radius:50%;object-fit:cover;border:1px solid #22d3ee;" />
            <span style="font-size:12.5px;font-weight:900;color:#67e8f9;">TRADE LENS BOT</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <span id="tl-lock-btn" style="cursor:pointer;font-size:10px;color:#c084fc;font-weight:800;">🔒 লক</span>
            <button id="tl-min" style="background:#1e293b;border:none;border-radius:7px;padding:3px 8px;color:#fff;cursor:pointer;font-size:11px;font-weight:800;">➖</button>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;background:#0f172a;border:1px solid #1e293b;border-radius:10px;padding:6px 8px;margin-bottom:8px;font-size:10.5px;color:#cbd5e1;">
          <span>স্ট্যাটাস: <b style="color:#34d399;">UNLOCKED</b></span>
          <span id="tl-auto-toggle" style="cursor:pointer;font-weight:800;color:${
            autoClickEnabled ? "#34d399" : "#f87171"
          };">অটো ক্লিক: ${autoClickEnabled ? "ON" : "OFF"}</span>
        </div>

        ${stepBody}
      </div>
    `;

    root.querySelector("#tl-min").onclick = () => {
      isExpanded = false;
      renderUI();
    };

    root.querySelector("#tl-lock-btn").onclick = () => {
      isUnlocked = false;
      localStorage.removeItem(LS_PASS);
      currentStep = "PASS";
      isExpanded = true;
      renderUI();
    };

    root.querySelector("#tl-auto-toggle").onclick = () => {
      autoClickEnabled = !autoClickEnabled;
      renderUI();
    };

    const backBtn = root.querySelector("#tl-back");
    if (backBtn) {
      backBtn.onclick = () => {
        currentStep = "TIMEFRAME";
        renderUI();
      };
    }

    root.querySelectorAll(".tl-tf").forEach((btn) => {
      btn.onclick = () => {
        selectedTimeframe = btn.dataset.t;
        currentStep = "COUNT";
        speakBn(`${selectedTimeframe} সিলেক্ট হয়েছে। কয়টি ট্রেড নিবেন?`);
        renderUI();
      };
    });

    root.querySelectorAll(".tl-cnt").forEach((btn) => {
      btn.onclick = () => {
        triggerScanAndTrade(Number(btn.dataset.c));
      };
    });
  }

  renderUI();
  if (!isUnlocked) {
    speakBn("স্বাগতম। বট ব্যবহার করতে পাস-কী দিন।");
  } else {
    speakBn("ট্রেড লেন্স বট চালু হয়েছে।");
  }
})();
