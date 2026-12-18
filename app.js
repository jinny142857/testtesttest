/*
 * ============================================================================
 *  서울원광초등학교 AI·에듀테크 활용 약속 — 앱 동작 스크립트
 *  - React·빌드·서버·AI API·외부 라이브러리 없이 순수 HTML/CSS/JS로 동작
 *  - 이름·서명·진행 상황은 메모리 변수에만 두며 어디에도 저장·전송하지 않음
 * ============================================================================
 */
(function () {
  "use strict";

  var CONTENT = window.PLEDGE_CONTENT;
  if (!CONTENT || !Array.isArray(CONTENT.values) || CONTENT.values.length === 0) {
    return;
  }

  var SVG_NS = "http://www.w3.org/2000/svg";
  var FULL_STEP_ORDER = ["comic", "explain", "mission", "pledge", "gacha"];
  var COMIC_PANEL_DURATION_MS = 5000;
  var COMIC_AUDIO_END_GAP_MS = 400;
  var COMIC_AUDIO_STALL_FALLBACK_MS = 12000;
  var STEP_LABELS = {
    comic: "4컷 만화",
    explain: "설명",
    mission: "상황 미션",
    pledge: "약속 체크",
    gacha: "키링 참 뽑기",
  };

  var FONT_DISPLAY =
    '"Galmuri11", "DungGeunMo", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
  var FONT_BODY =
    '"Gowun Dodum", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

  var INK = "#3E2723";
  var INK_MUTED = "#6D4C41";
  var INK_GRAY = "#666666";

  var appEl = document.getElementById("app");
  if (!appEl) {
    return;
  }

  /* --------------------------------------------------------------------------
     메모리 전용 상태 (localStorage / sessionStorage / 쿠키 / 서버 전송 없음)
     -------------------------------------------------------------------------- */
  function createInitialState() {
    var count = CONTENT.values.length;
    return {
      screen: "start", // start | select | value | sign | certificate
      valueIndex: 0,
      step: "explain", // comic | explain | mission | pledge | gacha
      comicPanelIndex: 0,
      comicStarted: false,
      soundEnabled: true,
      checked: CONTENT.values.map(function (v) {
        var pledges = Array.isArray(v.pledges) ? v.pledges : [];
        return pledges.map(function () {
          return false;
        });
      }),
      missionSelected: new Array(count).fill(null),
      missionOrderPicked: CONTENT.values.map(function () {
        return [];
      }),
      missionSolved: new Array(count).fill(false),
      collected: new Array(count).fill(false),
      gachaPhase: "ready", // ready | spinning | opening | opened
      justEarnedIndex: -1,
      studentName: "",
      signatureDataUrl: null,
      confirmReset: false,
      certStatus: "",
      certCleanFallback: false,
      // '미션 모아보기' 체험 전용 상태 (학생 진행·배지와 완전히 분리)
      previewValueIndex: 0,
      previewPicked: [],
      previewSolved: false,
      previewHubDone: new Array(count).fill(false),
    };
  }

  var state = createInitialState();
  var activeTimers = [];
  var resetConfirmTimer = null;
  var activeResizeObserver = null;
  var imageCache = {};
  var comicAudioEl = null;
  var comicAudioToken = 0;
  var activeSoundChangeHandler = null;
  var audioPreloadCache = {};

  function getSharedComicAudio() {
    if (!comicAudioEl && typeof window.Audio === "function") {
      comicAudioEl = new window.Audio();
      comicAudioEl.preload = "auto";
      comicAudioEl.setAttribute("playsinline", "");
    }
    return comicAudioEl;
  }

  function preloadAudioSafe(src) {
    if (!hasText(src) || typeof window.Audio !== "function") {
      return;
    }
    if (Object.prototype.hasOwnProperty.call(audioPreloadCache, src)) {
      return;
    }
    try {
      var a = new window.Audio();
      a.preload = "auto";
      a.src = src;
      audioPreloadCache[src] = a;
    } catch (_err) {
      // 오디오 미지원 환경은 조용히 무시
    }
  }

  function stopComicAudio() {
    comicAudioToken += 1;
    if (comicAudioEl) {
      comicAudioEl.onended = null;
      comicAudioEl.onerror = null;
      comicAudioEl.onloadedmetadata = null;
      try {
        comicAudioEl.pause();
        if (comicAudioEl.currentTime > 0) {
          comicAudioEl.currentTime = 0;
        }
      } catch (_err) {
        // 재생 전 상태 무시
      }
    }
  }

  function schedule(fn, ms) {
    var id = window.setTimeout(function () {
      activeTimers = activeTimers.filter(function (t) {
        return t !== id;
      });
      fn();
    }, ms);
    activeTimers.push(id);
    return id;
  }

  function clearTimers() {
    while (activeTimers.length > 0) {
      window.clearTimeout(activeTimers.pop());
    }
    if (resetConfirmTimer !== null) {
      window.clearTimeout(resetConfirmTimer);
      resetConfirmTimer = null;
    }
    if (activeResizeObserver) {
      activeResizeObserver.disconnect();
      activeResizeObserver = null;
    }
    activeSoundChangeHandler = null;
    stopComicAudio();
  }

  function prefersReducedMotion() {
    return (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function resetAll() {
    clearTimers();
    state = createInitialState();
    render();
  }

  /* --------------------------------------------------------------------------
     단계 계산: 만화/미션이 비어 있으면 자동으로 건너뛰고 설명부터 시작
     -------------------------------------------------------------------------- */
  function hasText(str) {
    return typeof str === "string" && str.trim().length > 0;
  }

  function getComicPanels(value) {
    if (!value || !value.comic || !Array.isArray(value.comic.panels)) {
      return [];
    }
    return value.comic.panels.filter(function (panel) {
      return (
        panel &&
        (hasText(panel.src) || hasText(panel.text) || hasText(panel.caption))
      );
    });
  }

  function isComicFilled(value) {
    return getComicPanels(value).length > 0;
  }

  function hasComicPanelAudio(value) {
    return getComicPanels(value).some(function (panel) {
      return hasText(panel.audioSrc);
    });
  }

  function isInteractiveMission(value) {
    return Boolean(
      value &&
        value.mission &&
        hasText(value.mission.type) &&
        Array.isArray(value.mission.items) &&
        value.mission.items.length > 0
    );
  }

  function isMissionFilled(value) {
    if (!value || !value.mission) {
      return false;
    }
    if (isInteractiveMission(value)) {
      return true;
    }
    return (
      hasText(value.mission.question) &&
      Array.isArray(value.mission.choices) &&
      value.mission.choices.some(function (choice) {
        return hasText(choice);
      })
    );
  }

  function getActiveSteps(value) {
    return FULL_STEP_ORDER.filter(function (stepName) {
      if (stepName === "comic") {
        return isComicFilled(value);
      }
      if (stepName === "mission") {
        return isMissionFilled(value);
      }
      return true;
    });
  }

  function getCollectedCount() {
    return state.collected.filter(Boolean).length;
  }

  function formatDateKorean(date) {
    return (
      date.getFullYear() +
      "년 " +
      (date.getMonth() + 1) +
      "월 " +
      date.getDate() +
      "일"
    );
  }

  function formatDateDots(date) {
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + ". " + m + ". " + d + ".";
  }

  function formatDateCompact(date) {
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return String(date.getFullYear()) + m + d;
  }

  /* --------------------------------------------------------------------------
     안전한 DOM / SVG 생성 도우미 (사용자 텍스트에 innerHTML 미사용)
     -------------------------------------------------------------------------- */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (typeof text === "string") {
      node.textContent = text;
    }
    return node;
  }

  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        node.setAttribute(key, String(attrs[key]));
      });
    }
    return node;
  }

  function createCheckSvg(size, color) {
    var svg = svgEl("svg", {
      width: size,
      height: size,
      viewBox: "0 0 16 16",
      "aria-hidden": "true",
    });
    svg.appendChild(
      svgEl("path", {
        d: "M2.5 8.5L6.2 12.2L13.5 4.2",
        fill: "none",
        stroke: color || INK,
        "stroke-width": 2.8,
        "stroke-linecap": "square",
        "stroke-linejoin": "miter",
      })
    );
    return svg;
  }

  function createCrossSvg(size, color) {
    var svg = svgEl("svg", {
      width: size,
      height: size,
      viewBox: "0 0 16 16",
      "aria-hidden": "true",
    });
    svg.appendChild(
      svgEl("path", {
        d: "M4 4L12 12M12 4L4 12",
        fill: "none",
        stroke: color || INK,
        "stroke-width": 2.8,
        "stroke-linecap": "square",
      })
    );
    return svg;
  }

  function createSoundSvg(size, enabled) {
    var svg = svgEl("svg", {
      width: size,
      height: size,
      viewBox: "0 0 20 20",
      "aria-hidden": "true",
      class: "sound-icon-svg",
    });
    svg.appendChild(
      svgEl("path", {
        d: "M2.5 7.2H5.8L10.2 3.5V16.5L5.8 12.8H2.5Z",
        fill: enabled ? INK : "none",
        stroke: INK,
        "stroke-width": 1.9,
        "stroke-linejoin": "miter",
      })
    );
    if (enabled) {
      svg.appendChild(
        svgEl("path", {
          d: "M13 6.8C14.2 7.8 14.8 8.9 14.8 10C14.8 11.1 14.2 12.2 13 13.2",
          fill: "none",
          stroke: INK,
          "stroke-width": 2,
          "stroke-linecap": "square",
        })
      );
      svg.appendChild(
        svgEl("path", {
          d: "M15.6 4.4C17.2 5.9 18 7.8 18 10C18 12.2 17.2 14.1 15.6 15.6",
          fill: "none",
          stroke: INK,
          "stroke-width": 2,
          "stroke-linecap": "square",
        })
      );
    } else {
      svg.appendChild(
        svgEl("path", {
          d: "M13 7L17.8 13M17.8 7L13 13",
          fill: "none",
          stroke: INK,
          "stroke-width": 2.2,
          "stroke-linecap": "square",
        })
      );
    }
    return svg;
  }

  function createSparkleSvg(size, fill) {
    var svg = svgEl("svg", {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      "aria-hidden": "true",
    });
    svg.appendChild(
      svgEl("path", {
        d: "M12 1L14.8 9.2L23 12L14.8 14.8L12 23L9.2 14.8L1 12L9.2 9.2Z",
        fill: fill || "#E9C14C",
        stroke: INK,
        "stroke-width": 2.4,
        "stroke-linejoin": "miter",
      })
    );
    return svg;
  }

  /* 참고 이미지 감성의 순수 SVG Y2K 캡슐 뽑기 기계 (생성형 AI 그림 아님) */
  function createGachaMachineSvg(accentColor, className, highlightColor) {
    var svg = svgEl("svg", {
      viewBox: "0 0 240 304",
      class: className || "start-machine-svg",
      "aria-hidden": "true",
    });

    // 받침 다리
    svg.appendChild(
      svgEl("rect", { x: 46, y: 278, width: 34, height: 18, fill: "#D4B595", stroke: INK, "stroke-width": 5 })
    );
    svg.appendChild(
      svgEl("rect", { x: 160, y: 278, width: 34, height: 18, fill: "#D4B595", stroke: INK, "stroke-width": 5 })
    );

    // 윗뚜껑
    svg.appendChild(
      svgEl("rect", { x: 96, y: 8, width: 48, height: 16, fill: accentColor, stroke: INK, "stroke-width": 5 })
    );
    svg.appendChild(
      svgEl("rect", { x: 34, y: 22, width: 172, height: 24, fill: accentColor, stroke: INK, "stroke-width": 5 })
    );

    // 투명 유리창 프레임
    svg.appendChild(
      svgEl("rect", { x: 40, y: 46, width: 160, height: 112, fill: "#FFFDF7", stroke: INK, "stroke-width": 5 })
    );

    // 유리 내부 캡슐 5개 (5대 가치 파스텔 색)
    var vals = CONTENT.values;
    var capsules = [
      { cx: 76, cy: 132, color: vals[0 % vals.length].color },
      { cx: 120, cy: 132, color: highlightColor || vals[1 % vals.length].color },
      { cx: 164, cy: 132, color: vals[2 % vals.length].color },
      { cx: 98, cy: 96, color: vals[3 % vals.length].color },
      { cx: 142, cy: 96, color: vals[4 % vals.length].color },
    ];

    capsules.forEach(function (cap) {
      var r = 20;
      svg.appendChild(
        svgEl("circle", { cx: cap.cx, cy: cap.cy, r: r, fill: "#FFFFFF", stroke: INK, "stroke-width": 4 })
      );
      svg.appendChild(
        svgEl("path", {
          d:
            "M " +
            (cap.cx - r) +
            " " +
            cap.cy +
            " A " +
            r +
            " " +
            r +
            " 0 0 1 " +
            (cap.cx + r) +
            " " +
            cap.cy +
            " Z",
          fill: cap.color,
          stroke: INK,
          "stroke-width": 4,
        })
      );
      svg.appendChild(
        svgEl("rect", { x: cap.cx - 8, y: cap.cy - 11, width: 6, height: 4, fill: "#FFFFFF" })
      );
    });

    // 유리 반사 빛
    svg.appendChild(
      svgEl("rect", { x: 50, y: 56, width: 10, height: 28, fill: "#D6E4FA", opacity: 0.9 })
    );
    svg.appendChild(
      svgEl("rect", { x: 50, y: 90, width: 10, height: 8, fill: "#D6E4FA", opacity: 0.9 })
    );

    // 몸통 테두리 및 전면 크림 패널
    svg.appendChild(
      svgEl("rect", { x: 34, y: 158, width: 172, height: 122, fill: accentColor, stroke: INK, "stroke-width": 5 })
    );
    svg.appendChild(
      svgEl("rect", { x: 50, y: 172, width: 140, height: 94, fill: "#F9EBD2", stroke: INK, "stroke-width": 4 })
    );

    // 동전 투입구 (오른쪽 상단)
    svg.appendChild(
      svgEl("rect", { x: 162, y: 184, width: 16, height: 28, fill: "#D8D8D8", stroke: INK, "stroke-width": 3 })
    );
    svg.appendChild(
      svgEl("rect", { x: 168, y: 190, width: 4, height: 16, fill: INK })
    );

    // 작은 장식 버튼 2개 (왼쪽 상단, 비클릭 그래픽)
    svg.appendChild(
      svgEl("rect", { x: 62, y: 184, width: 14, height: 14, fill: "#E9C14C", stroke: INK, "stroke-width": 3 })
    );
    svg.appendChild(
      svgEl("rect", { x: 62, y: 204, width: 14, height: 14, fill: "#F07CA8", stroke: INK, "stroke-width": 3 })
    );

    // 회전 가능한 손잡이 (중심 120, 218)
    var dialGroup = svgEl("g", { class: "gacha-dial-group" });
    dialGroup.appendChild(
      svgEl("circle", { cx: 120, cy: 218, r: 28, fill: "#FFF8EC", stroke: INK, "stroke-width": 5 })
    );
    dialGroup.appendChild(
      svgEl("circle", { cx: 120, cy: 218, r: 20, fill: "#E9C14C", stroke: INK, "stroke-width": 3 })
    );
    dialGroup.appendChild(
      svgEl("rect", { x: 96, y: 212, width: 48, height: 12, fill: "#FFFFFF", stroke: INK, "stroke-width": 4 })
    );
    dialGroup.appendChild(
      svgEl("circle", { cx: 120, cy: 218, r: 5, fill: INK })
    );
    svg.appendChild(dialGroup);

    // 하단 캡슐 나오는 곳
    svg.appendChild(
      svgEl("rect", { x: 86, y: 254, width: 68, height: 26, fill: "#5A3B35", stroke: INK, "stroke-width": 4 })
    );
    svg.appendChild(
      svgEl("rect", { x: 94, y: 258, width: 52, height: 10, fill: "#D4B595", stroke: INK, "stroke-width": 2 })
    );

    return svg;
  }

  /* 생성형 AI 제작 표시 (작은 회색 글씨) */
  function createAiCredit(text, extraClass) {
    var cls = extraClass ? "ai-credit " + extraClass : "ai-credit";
    return el("p", cls, text || CONTENT.aiCreditText || "생성형 AI로 제작");
  }

  function getBadgeCreditText(badge) {
    return (
      (badge && badge.creditText) ||
      CONTENT.badgeCreditText ||
      "배지 그림: 생성형 AI로 제작"
    );
  }

  function hasAnyAiBadge() {
    return CONTENT.values.some(function (v) {
      return v && v.badge && hasText(v.badge.src) && v.badge.isAiGenerated;
    });
  }

  /* 오디오 재생 박스 (향후 음성 경로가 채워질 때만 표시) */
  function createAudioBox(src, isAiGenerated, label) {
    if (!hasText(src)) {
      return null;
    }
    var wrap = el("div", "audio-box");
    var audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "none";
    audio.src = src;
    audio.setAttribute("aria-label", label || "음성 듣기");
    wrap.appendChild(audio);
    if (isAiGenerated) {
      wrap.appendChild(createAiCredit());
    }
    return wrap;
  }

  /* 이미지 피겨 (향후 그림 경로가 채워질 때만 표시, AI 제작 시 하단 회색 표시) */
  function createMediaFigure(src, alt, isAiGenerated) {
    if (!hasText(src)) {
      return null;
    }
    var fig = el("figure", "media-figure");
    var img = document.createElement("img");
    img.className = "media-figure-img";
    img.src = src;
    img.alt = alt || "";
    img.referrerPolicy = "no-referrer";
    img.onerror = function () {
      fig.remove();
    };
    fig.appendChild(img);
    if (isAiGenerated) {
      fig.appendChild(createAiCredit());
    }
    return fig;
  }

  /* 교표 자리 (지금은 회색 자리에 이름만 / 그림 넣으면 자동 교체) */
  function createEmblemNode(small) {
    var emblem = (CONTENT.school && CONTENT.school.emblem) || {};
    var label = emblem.label || "교표";
    var wrap = el("div", "emblem-wrap");
    var box = el("div", small ? "emblem-box emblem-box--sm" : "emblem-box");

    if (hasText(emblem.src)) {
      box.classList.add("has-image");
      var img = document.createElement("img");
      img.src = emblem.src;
      img.alt = CONTENT.school.name + " " + label;
      img.referrerPolicy = "no-referrer";
      img.onerror = function () {
        box.classList.remove("has-image");
        box.textContent = "";
        box.appendChild(el("span", "emblem-label", label));
      };
      box.appendChild(img);
      wrap.appendChild(box);
      if (emblem.isAiGenerated) {
        wrap.appendChild(createAiCredit());
      }
    } else {
      box.appendChild(el("span", "emblem-label", label));
      wrap.appendChild(box);
    }

    return wrap;
  }

  /* 배지 타일 (지금은 회색 자리에 이름만 / 얻지 못하면 흑백) */
  function createBadgeNode(value, options) {
    var opts = options || {};
    var unlocked = Boolean(opts.unlocked);
    var size = opts.size || "sm"; // sm | md | lg
    var hideCredit = Boolean(opts.hideCredit);
    var badge = value.badge || {};
    var label = badge.label || value.name;
    var hasImg = hasText(badge.src);

    var wrap = el("div", "badge-wrap");
    var tileClass = "badge-tile";
    if (size === "md") {
      tileClass += " badge-tile--md";
    } else if (size === "lg") {
      tileClass += " badge-tile--lg";
    }
    if (hasImg) {
      tileClass += " has-image";
    }
    if (!unlocked) {
      tileClass += " is-locked";
    }

    var tile = el("div", tileClass);
    if (unlocked) {
      tile.style.setProperty("--badge-color", value.color);
    }
    tile.setAttribute(
      "aria-label",
      label + " 키링 참 " + (unlocked ? "고리에 달림" : "아직 얻지 못함")
    );

    var inner = el("div", "badge-tile-inner");
    var creditNode = null;
    if (hasImg) {
      var img = document.createElement("img");
      img.src = badge.src;
      img.alt = label + " 키링 참";
      img.referrerPolicy = "no-referrer";
      img.onerror = function () {
        tile.classList.remove("has-image");
        inner.textContent = "";
        inner.appendChild(el("span", "badge-tile-name", label));
        if (creditNode && creditNode.parentNode) {
          creditNode.parentNode.removeChild(creditNode);
        }
      };
      inner.appendChild(img);
    } else {
      inner.appendChild(el("span", "badge-tile-name", label));
    }
    tile.appendChild(inner);

    if (unlocked) {
      var mark = el("span", "badge-check-mark");
      mark.appendChild(createCheckSvg(size === "lg" ? 16 : 12, INK));
      tile.appendChild(mark);
    }

    wrap.appendChild(tile);

    if (hasImg && badge.isAiGenerated && !hideCredit) {
      creditNode = createAiCredit(getBadgeCreditText(badge));
      wrap.appendChild(creditNode);
    }

    return wrap;
  }

  /* 참고 이미지 스타일 블록형 진행 바 */
  function createPixelProgress(total, currentIndex, labelText, highlightCurrent) {
    var showCurrent = highlightCurrent !== false;
    var wrap = el("div", "pixel-progress");
    var track = el("div", "pixel-progress-track");
    track.setAttribute("aria-hidden", "true");

    for (var i = 0; i < total; i += 1) {
      var blockClass = "pixel-progress-block";
      if (i < currentIndex) {
        blockClass += " is-filled";
      } else if (showCurrent && i === currentIndex) {
        blockClass += " is-current";
      }
      track.appendChild(el("span", blockClass));
    }

    wrap.appendChild(track);
    if (labelText) {
      wrap.appendChild(el("span", "pixel-progress-label", labelText));
    }
    return wrap;
  }

  /* --------------------------------------------------------------------------
     화면 이동 로직
     -------------------------------------------------------------------------- */
  function hasAnyProgress() {
    if (state.studentName.trim().length > 0 || state.signatureDataUrl) {
      return true;
    }
    if (getCollectedCount() > 0) {
      return true;
    }
    return state.checked.some(function (row) {
      return row.some(Boolean);
    });
  }

  function goToValueStep(valueIndex, step) {
    clearTimers();
    state.screen = "value";
    state.valueIndex = valueIndex;
    state.step = step;
    state.confirmReset = false;
    state.justEarnedIndex = -1;
    if (step === "comic") {
      state.comicPanelIndex = 0;
      state.comicStarted = false;
    }
    if (step === "gacha") {
      state.gachaPhase = state.collected[valueIndex] ? "opened" : "ready";
    }
    render();
  }

  function goToSelectScreen() {
    clearTimers();
    state.screen = "select";
    state.confirmReset = false;
    state.justEarnedIndex = -1;
    render();
  }

  function startApp() {
    goToSelectScreen();
  }

  function goNextFromValue(isAuto) {
    if (state.step === "comic" && !isAuto) {
      return;
    }
    if (
      state.step === "mission" &&
      !state.missionSolved[state.valueIndex] &&
      !isAuto
    ) {
      return;
    }
    var value = CONTENT.values[state.valueIndex];
    var steps = getActiveSteps(value);
    var pos = steps.indexOf(state.step);

    if (pos >= 0 && pos < steps.length - 1) {
      goToValueStep(state.valueIndex, steps[pos + 1]);
      return;
    }

    if (getCollectedCount() === CONTENT.values.length) {
      clearTimers();
      state.screen = "sign";
      state.confirmReset = false;
      state.justEarnedIndex = -1;
      render();
      return;
    }

    goToSelectScreen();
  }

  function goPrevFromValue() {
    var value = CONTENT.values[state.valueIndex];
    var steps = getActiveSteps(value);
    var pos = steps.indexOf(state.step);

    if (pos > 0) {
      goToValueStep(state.valueIndex, steps[pos - 1]);
      return;
    }

    goToSelectScreen();
  }

  function handleResetButtonClick() {
    if (!hasAnyProgress() || state.screen === "certificate") {
      resetAll();
      return;
    }
    if (state.confirmReset) {
      resetAll();
      return;
    }
    state.confirmReset = true;
    var btn = document.getElementById("reset-home-btn");
    if (btn) {
      btn.textContent = "한 번 더 누르면 처음";
    }
    if (resetConfirmTimer !== null) {
      window.clearTimeout(resetConfirmTimer);
    }
    resetConfirmTimer = window.setTimeout(function () {
      state.confirmReset = false;
      var liveBtn = document.getElementById("reset-home-btn");
      if (liveBtn) {
        liveBtn.textContent = "처음으로";
      }
      resetConfirmTimer = null;
    }, 3200);
  }

  /* --------------------------------------------------------------------------
     창 제목줄 & 하단 5칸 스티커 보관 바
     -------------------------------------------------------------------------- */
  function syncSoundToggleButton(btn) {
    if (!btn) {
      return;
    }
    var enabled = Boolean(state.soundEnabled);
    btn.textContent = "";
    btn.className = enabled
      ? "btn btn-titlebar btn-sound-toggle"
      : "btn btn-titlebar btn-sound-toggle is-muted";
    btn.appendChild(createSoundSvg(16, enabled));
    btn.appendChild(el("span", "", enabled ? "소리 켜짐" : "소리 꺼짐"));
    btn.setAttribute("aria-pressed", enabled ? "true" : "false");
    btn.setAttribute(
      "aria-label",
      enabled ? "소리 켜짐, 누르면 소리 끄기" : "소리 꺼짐, 누르면 소리 켜기"
    );
  }

  function handleSoundToggleClick() {
    state.soundEnabled = !state.soundEnabled;
    syncSoundToggleButton(document.getElementById("global-sound-btn"));
    if (typeof activeSoundChangeHandler === "function") {
      activeSoundChangeHandler(state.soundEnabled);
    } else if (!state.soundEnabled) {
      stopComicAudio();
    }
  }

  function createTitleBar(titleText, progressNode, showReset) {
    var bar = el(
      "header",
      progressNode ? "window-titlebar" : "window-titlebar window-titlebar--no-center"
    );

    var left = el("div", "titlebar-left");
    left.appendChild(el("h1", "titlebar-title", titleText));
    bar.appendChild(left);

    if (progressNode) {
      var center = el("div", "titlebar-center");
      center.appendChild(progressNode);
      bar.appendChild(center);
    }

    var right = el("div", "titlebar-right");

    var soundBtn = el("button", "btn btn-titlebar btn-sound-toggle");
    soundBtn.type = "button";
    soundBtn.id = "global-sound-btn";
    syncSoundToggleButton(soundBtn);
    soundBtn.addEventListener("click", handleSoundToggleClick);
    right.appendChild(soundBtn);

    if (showReset) {
      var resetBtn = el(
        "button",
        "btn btn-titlebar",
        state.confirmReset ? "한 번 더 누르면 처음" : "처음으로"
      );
      resetBtn.type = "button";
      resetBtn.id = "reset-home-btn";
      resetBtn.addEventListener("click", handleResetButtonClick);
      right.appendChild(resetBtn);
    }
    bar.appendChild(right);

    return bar;
  }

  function createBadgeDock() {
    var dock = el("aside", "badge-dock");
    dock.setAttribute("aria-label", "내 디벗 키링 고리");

    dock.appendChild(el("span", "dock-label", CONTENT.app.dockTitle || "내 키링"));

    var center = el("div", "dock-center");
    var slots = el("div", "dock-slots");
    CONTENT.values.forEach(function (value, idx) {
      var slotClass = "dock-slot";
      if (state.screen === "value" && state.valueIndex === idx) {
        slotClass += " is-active";
      }
      if (state.justEarnedIndex === idx) {
        slotClass += " is-just-earned";
      }
      var slot = el("div", slotClass);
      slot.appendChild(
        createBadgeNode(value, {
          unlocked: state.collected[idx],
          size: "sm",
          hideCredit: true,
        })
      );
      slots.appendChild(slot);
    });
    center.appendChild(slots);
    if (hasAnyAiBadge()) {
      center.appendChild(createAiCredit(getBadgeCreditText(), "dock-ai-credit"));
    }
    dock.appendChild(center);

    dock.appendChild(
      el("span", "dock-count", getCollectedCount() + " / " + CONTENT.values.length)
    );

    return dock;
  }

  /* --------------------------------------------------------------------------
     배경 그림 레이어 (1장을 시작·가치 고르기는 선명하게, 나머지는 연하게)
     -------------------------------------------------------------------------- */
  function createBackgroundBackdrop(mode) {
    var bg = CONTENT.background || {};
    if (!hasText(bg.src)) {
      return null;
    }
    var wrap = el(
      "div",
      mode === "vivid"
        ? "bg-backdrop bg-backdrop--vivid"
        : "bg-backdrop bg-backdrop--soft"
    );
    wrap.setAttribute("aria-hidden", "true");

    var img = document.createElement("img");
    img.className = "bg-backdrop-img";
    img.src = bg.src;
    img.alt = "";
    img.referrerPolicy = "no-referrer";
    img.onerror = function () {
      wrap.remove();
    };
    wrap.appendChild(img);
    wrap.appendChild(el("div", "bg-backdrop-wash"));
    return wrap;
  }

  /* --------------------------------------------------------------------------
     화면 1: 시작 화면
     -------------------------------------------------------------------------- */
  function renderStartScreen() {
    var win = el("main", "retro-window retro-window--start");
    win.appendChild(
      createTitleBar(
        CONTENT.app.conceptName + " · " + CONTENT.school.name,
        null,
        false
      )
    );

    var body = el("div", "window-body");

    // 시작 화면 맨 위 가이드라인 출처 한 줄
    body.appendChild(el("p", "start-source-banner", CONTENT.app.sourceNotice));

    var inner = el("div", "start-body-inner");
    var info = el("div", "start-info");

    var schoolRow = el("div", "school-row");
    schoolRow.appendChild(createEmblemNode(false));
    var schoolBlock = el("div", "school-name-block");
    schoolBlock.appendChild(el("p", "school-name", CONTENT.school.name));
    schoolBlock.appendChild(el("p", "concept-sub", CONTENT.app.conceptName));
    schoolRow.appendChild(schoolBlock);
    info.appendChild(schoolRow);

    info.appendChild(el("h2", "start-title", CONTENT.app.title));
    info.appendChild(el("p", "start-summary", CONTENT.app.startSummary));

    var actions = el("div", "start-actions");
    var startBtn = el(
      "button",
      "btn btn-primary btn-primary--yellow btn-lg",
      CONTENT.app.startButton
    );
    startBtn.type = "button";
    startBtn.addEventListener("click", startApp);
    actions.appendChild(startBtn);

    var hubBtn = el("button", "btn btn-sm start-hub-btn", "미션 모아보기");
    hubBtn.type = "button";
    hubBtn.id = "open-mission-hub-btn";
    hubBtn.addEventListener("click", openMissionHub);
    actions.appendChild(hubBtn);
    info.appendChild(actions);

    inner.appendChild(info);
    body.appendChild(inner);
    win.appendChild(body);
    return win;
  }

  function openMissionHub() {
    clearTimers();
    state.screen = "missionHub";
    state.confirmReset = false;
    render();
  }

  function openMissionPreview(valueIndex) {
    clearTimers();
    state.screen = "missionPreview";
    state.previewValueIndex = valueIndex;
    state.previewPicked = [];
    state.previewSolved = false;
    state.confirmReset = false;
    render();
  }

  function returnToStartPreservingProgress() {
    clearTimers();
    state.screen = "start";
    state.confirmReset = false;
    render();
  }

  /* --------------------------------------------------------------------------
     화면 1-2: 가치 고르기 화면 (배경 그림 속 비워 둔 5곳에 버튼 배치)
     -------------------------------------------------------------------------- */
  function renderSelectScreen() {
    var frag = document.createDocumentFragment();
    var collected = getCollectedCount();
    var total = CONTENT.values.length;
    var allDone = collected === total;
    var bg = CONTENT.background || {};

    // 배경 그림(1376×768)과 5개 버튼 좌표를 하나로 맞춘 스테이지
    var stage = el("main", "scene-stage");
    stage.setAttribute("aria-label", "나만의 디벗 키링 공방 가치 고르기");

    if (hasText(bg.src)) {
      var img = document.createElement("img");
      img.className = "scene-stage-img";
      img.src = bg.src;
      img.alt = "";
      img.referrerPolicy = "no-referrer";
      img.onerror = function () {
        img.remove();
      };
      stage.appendChild(img);
    }

    var spotsLayer = el("div", "scene-spots");
    var defaultSpots = [
      { x: 24.6, y: 36.8 },
      { x: 50.0, y: 40.5 },
      { x: 75.4, y: 36.8 },
      { x: 28.4, y: 73.0 },
      { x: 71.6, y: 73.0 },
    ];

    CONTENT.values.forEach(function (val, idx) {
      var isDone = Boolean(state.collected[idx]);
      var pos = val.spot || defaultSpots[idx % defaultSpots.length];
      var btn = el("button", isDone ? "spot-btn is-done" : "spot-btn");
      btn.type = "button";
      btn.style.left = pos.x + "%";
      btn.style.top = pos.y + "%";
      btn.style.setProperty("--spot-color", val.color);
      btn.setAttribute(
        "aria-label",
        val.order + ". " + val.name + (isDone ? " (완료, 다시 보기)" : " 시작하기")
      );

      btn.appendChild(createBadgeNode(val, { unlocked: isDone, size: "md" }));

      var plate = el("span", "spot-plate");
      plate.appendChild(el("span", "spot-plate-bar"));
      var plateBody = el("span", "spot-plate-body");
      plateBody.appendChild(el("span", "spot-name", val.order + ". " + val.name));
      plateBody.appendChild(
        el("span", "spot-status", isDone ? "완료" : "선택하기")
      );
      plate.appendChild(plateBody);
      btn.appendChild(plate);

      btn.addEventListener("click", function () {
        var steps = getActiveSteps(val);
        goToValueStep(idx, steps[0]);
      });

      spotsLayer.appendChild(btn);
    });

    stage.appendChild(spotsLayer);
    frag.appendChild(stage);

    // 상단 제목줄 + 안내 반투명 판
    var hudTop = el("div", "select-hud-top");
    var topbar = el("div", "select-topbar");
    var progress = createPixelProgress(
      total,
      collected,
      "키링 참 " + collected + "/" + total,
      false
    );
    topbar.appendChild(
      createTitleBar(
        CONTENT.app.conceptName + " · " + (CONTENT.app.selectTitle || "가치 고르기"),
        progress,
        true
      )
    );
    hudTop.appendChild(topbar);

    var banner = el("div", "select-banner");
    banner.appendChild(
      el(
        "p",
        "select-banner-text",
        allDone
          ? CONTENT.app.selectDoneHint ||
              "키링 참을 모두 모았어요! 다짐서를 완성해 보세요."
          : CONTENT.app.selectHint ||
              "5가지 핵심 가치 중 하나를 골라 약속을 확인하고 키링 참을 달아 보세요."
      )
    );
    if (allDone) {
      var makeBtn = el(
        "button",
        "btn btn-primary btn-primary--yellow btn-sm",
        "다짐서 만들기"
      );
      makeBtn.type = "button";
      makeBtn.addEventListener("click", function () {
        clearTimers();
        state.screen = "sign";
        render();
      });
      banner.appendChild(makeBtn);
    }
    hudTop.appendChild(banner);
    frag.appendChild(hudTop);

    return frag;
  }

  /* --------------------------------------------------------------------------
     화면 2: 가치 단계 화면 (만화 → 설명 → 미션 → 약속 → 배지)
     -------------------------------------------------------------------------- */
  function createStageHeader(value, headingText, rightText) {
    var head = el("div", "stage-head");
    var left = el("div", "stage-head-left");
    left.appendChild(
      el(
        "p",
        "stage-kicker",
        value.order +
          "번째 핵심 가치 · " +
          value.order +
          " / " +
          CONTENT.values.length +
          " · " +
          STEP_LABELS[state.step]
      )
    );

    var h2 = el("h2", "stage-heading");
    var swatch = el("span", "value-swatch");
    swatch.setAttribute("aria-hidden", "true");
    h2.appendChild(swatch);
    h2.appendChild(document.createTextNode(headingText));
    left.appendChild(h2);

    head.appendChild(left);
    if (rightText) {
      head.appendChild(el("p", "stage-counter", rightText));
    }
    return head;
  }

  function createComicBubble(panel) {
    var line = hasText(panel.text) ? panel.text.trim() : "";
    if (!line) {
      return null;
    }
    var pos = panel.bubble || {};
    var align = pos.align || "center";
    var tail = pos.tail || "bottom";
    var bubbleClass = "comic-bubble comic-bubble--" + align + " comic-bubble--tail-" + tail;
    var bubble = el("div", bubbleClass);

    if (align === "right") {
      bubble.style.right = (typeof pos.x === "number" ? pos.x : 3) + "%";
    } else {
      bubble.style.left = (typeof pos.x === "number" ? pos.x : 50) + "%";
    }
    bubble.style.top = (typeof pos.y === "number" ? pos.y : 2.5) + "%";
    if (typeof pos.maxWidth === "number") {
      bubble.style.maxWidth = pos.maxWidth + "%";
    }
    if (typeof pos.tailX === "number") {
      bubble.style.setProperty("--tail-x", pos.tailX + "%");
    }
    if (typeof pos.tailY === "number") {
      bubble.style.setProperty("--tail-y", pos.tailY + "%");
    }

    if (hasText(panel.speaker)) {
      bubble.appendChild(el("span", "comic-bubble-speaker", panel.speaker.trim()));
    }
    bubble.appendChild(el("span", "comic-bubble-text", line));
    return bubble;
  }

  function renderComicBody(value, body) {
    var comic = value.comic || {};
    var panels = getComicPanels(value);
    var hasAudio = hasComicPanelAudio(value);
    var durationMs =
      typeof comic.durationMs === "number" && comic.durationMs > 0
        ? comic.durationMs
        : COMIC_PANEL_DURATION_MS;
    var targetValueIndex = state.valueIndex;

    if (panels.length === 0) {
      goNextFromValue(true);
      return "";
    }

    // 다음 컷 전환 시 끊김 없이 나오도록 그림과 음성을 미리 불러오기
    panels.forEach(function (p) {
      if (hasText(p.src)) {
        loadImageSafe(p.src);
      }
      if (hasText(p.audioSrc)) {
        preloadAudioSafe(p.audioSrc);
      }
    });

    body.appendChild(
      createStageHeader(value, value.name + " " + (comic.title || "4컷 만화"))
    );

    var layout = el("div", "comic-layout");

    var comicAudio = createAudioBox(
      comic.audioSrc,
      comic.audioIsAiGenerated,
      value.name + " 만화 음성 듣기"
    );
    if (comicAudio) {
      layout.appendChild(comicAudio);
    }

    var viewer = el("div", "comic-viewer");
    var frameSlot = el("div", "comic-frame-slot");
    var frame = el("div", "comic-frame");
    frame.setAttribute("aria-live", "polite");
    frameSlot.appendChild(frame);
    viewer.appendChild(frameSlot);

    var hasAiPanel =
      Boolean(comic.isAiGenerated) ||
      panels.some(function (p) {
        return Boolean(p.isAiGenerated);
      });
    var hasAiAudio =
      Boolean(comic.audioIsAiGenerated) ||
      panels.some(function (p) {
        return hasText(p.audioSrc) && Boolean(p.audioIsAiGenerated);
      });
    if (hasAiPanel || hasAiAudio) {
      var defaultCredit =
        hasAiPanel && hasAiAudio
          ? "그림·목소리: 생성형 AI로 제작"
          : hasAiPanel
            ? "그림: 생성형 AI로 제작"
            : "목소리: 생성형 AI로 제작";
      viewer.appendChild(
        createAiCredit(comic.creditText || defaultCredit, "comic-ai-credit")
      );
    }

    // 진행 바만 표시 (컷 번호·컷 설명·컷 고르기 버튼 없음, 클릭 불가)
    var progressBar = el("div", "comic-progress-bar");
    progressBar.setAttribute("role", "progressbar");
    progressBar.setAttribute("aria-label", "만화 진행 상태");
    progressBar.setAttribute("aria-valuemin", "0");
    progressBar.setAttribute("aria-valuemax", String(panels.length));
    progressBar.style.gridTemplateColumns = "repeat(" + panels.length + ", 1fr)";
    progressBar.style.setProperty("--comic-duration", durationMs + "ms");

    var segFills = [];
    for (var i = 0; i < panels.length; i += 1) {
      var seg = el("div", "comic-progress-seg");
      var fill = el("span", "comic-progress-fill");
      seg.appendChild(fill);
      progressBar.appendChild(seg);
      segFills.push(seg);
    }
    viewer.appendChild(progressBar);
    layout.appendChild(viewer);
    body.appendChild(layout);

    var panelTimers = [];

    function isStillOnThisComic() {
      return (
        state.screen === "value" &&
        state.step === "comic" &&
        state.valueIndex === targetValueIndex
      );
    }

    function schedulePanel(fn, ms) {
      var id = schedule(function () {
        panelTimers = panelTimers.filter(function (t) {
          return t !== id;
        });
        fn();
      }, ms);
      panelTimers.push(id);
      return id;
    }

    function clearPanelTimers() {
      while (panelTimers.length > 0) {
        var id = panelTimers.pop();
        window.clearTimeout(id);
        activeTimers = activeTimers.filter(function (t) {
          return t !== id;
        });
      }
    }

    function getHintText() {
      if (!state.comicStarted && hasAudio && state.soundEnabled) {
        return "버튼을 누르면 소리와 함께 만화가 시작돼요.";
      }
      if (hasAudio && state.soundEnabled) {
        return "대사가 끝나면 다음 컷으로 자동으로 넘어가요.";
      }
      if (hasAudio) {
        return "소리가 꺼져 있어 5초마다 자동으로 넘어가요.";
      }
      return "만화가 끝나면 설명 화면으로 자동으로 넘어가요.";
    }

    function syncComicHint() {
      var hintEl = document.getElementById("value-footer-hint");
      if (hintEl) {
        hintEl.textContent = getHintText();
      }
    }

    function updateProgressSegments(activeIdx, activeDurationMs, mode) {
      var dur = Math.max(200, Math.round(activeDurationMs || durationMs));
      progressBar.setAttribute(
        "aria-valuenow",
        mode === "idle" ? "0" : String(activeIdx + 1)
      );
      segFills.forEach(function (seg, sIdx) {
        seg.className = "comic-progress-seg";
        var oldFill = seg.firstChild;
        var freshFill = el("span", "comic-progress-fill");
        if (mode === "done" && sIdx <= activeIdx) {
          seg.className = "comic-progress-seg is-done";
        } else if (mode === "playing" && sIdx < activeIdx) {
          seg.className = "comic-progress-seg is-done";
        } else if (mode === "playing" && sIdx === activeIdx) {
          seg.style.setProperty("--comic-duration", dur + "ms");
          seg.className = "comic-progress-seg is-active";
        }
        if (oldFill) {
          seg.replaceChild(freshFill, oldFill);
        } else {
          seg.appendChild(freshFill);
        }
      });
    }

    function advanceFromPanel(panelIdx) {
      if (!isStillOnThisComic()) {
        return;
      }
      clearPanelTimers();
      stopComicAudio();
      if (panelIdx < panels.length - 1) {
        showPanel(panelIdx + 1);
      } else {
        goNextFromValue(true);
      }
    }

    function startPanelSilentTimer(panelIdx, waitMs) {
      var ms = typeof waitMs === "number" && waitMs > 0 ? waitMs : durationMs;
      updateProgressSegments(panelIdx, ms, "playing");
      schedulePanel(function () {
        advanceFromPanel(panelIdx);
      }, ms);
    }

    function playCurrentPanel(panelIdx) {
      clearPanelTimers();
      stopComicAudio();

      var panel = panels[panelIdx];
      if (!panel || !state.soundEnabled || !hasText(panel.audioSrc)) {
        startPanelSilentTimer(panelIdx, durationMs);
        return;
      }

      var audio = getSharedComicAudio();
      if (!audio) {
        startPanelSilentTimer(panelIdx, durationMs);
        return;
      }

      var myToken = comicAudioToken;
      var estMs =
        typeof panel.audioDurationMs === "number" && panel.audioDurationMs > 0
          ? panel.audioDurationMs
          : durationMs;
      var settled = false;

      function fallbackToSilent() {
        if (settled || myToken !== comicAudioToken || !isStillOnThisComic()) {
          return;
        }
        settled = true;
        clearPanelTimers();
        stopComicAudio();
        startPanelSilentTimer(panelIdx, durationMs);
      }

      updateProgressSegments(panelIdx, estMs, "playing");

      // 음성 파일 오류·지연 시 학생이 멈추지 않도록 안전 제한 시간 설정
      var safetyMs = Math.max(COMIC_AUDIO_STALL_FALLBACK_MS, estMs + 5000);
      schedulePanel(fallbackToSilent, safetyMs);

      audio.onloadedmetadata = function () {
        if (settled || myToken !== comicAudioToken || !isStillOnThisComic()) {
          return;
        }
        if (
          typeof audio.duration === "number" &&
          isFinite(audio.duration) &&
          audio.duration > 0.2
        ) {
          var realMs = Math.round(audio.duration * 1000);
          if (Math.abs(realMs - estMs) > 250) {
            estMs = realMs;
            updateProgressSegments(panelIdx, realMs, "playing");
          }
        }
      };

      audio.onended = function () {
        if (settled || myToken !== comicAudioToken || !isStillOnThisComic()) {
          return;
        }
        settled = true;
        clearPanelTimers();
        updateProgressSegments(panelIdx, estMs, "done");
        schedulePanel(function () {
          advanceFromPanel(panelIdx);
        }, COMIC_AUDIO_END_GAP_MS);
      };

      audio.onerror = fallbackToSilent;

      try {
        audio.src = panel.audioSrc;
        if (typeof audio.load === "function") {
          audio.load();
        }
        var playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(function () {
            fallbackToSilent();
          });
        }
      } catch (_err) {
        fallbackToSilent();
      }
    }

    function showPanel(panelIdx) {
      if (!isStillOnThisComic()) {
        return;
      }
      var panel = panels[panelIdx];
      state.comicPanelIndex = panelIdx;
      frame.textContent = "";

      if (hasText(panel.src)) {
        var img = document.createElement("img");
        img.className = "comic-single-img";
        img.src = panel.src;
        img.alt = panel.alt || value.name + " 만화 장면";
        img.referrerPolicy = "no-referrer";
        frame.appendChild(img);
      }

      var bubble = createComicBubble(panel);
      if (bubble) {
        frame.appendChild(bubble);
      }

      syncComicHint();
      playCurrentPanel(panelIdx);
    }

    function showStartGate() {
      clearPanelTimers();
      stopComicAudio();
      state.comicPanelIndex = 0;
      frame.textContent = "";

      var firstPanel = panels[0];
      if (firstPanel && hasText(firstPanel.src)) {
        var previewImg = document.createElement("img");
        previewImg.className = "comic-single-img comic-single-img--preview";
        previewImg.src = firstPanel.src;
        previewImg.alt = firstPanel.alt || value.name + " 만화 첫 장면";
        previewImg.referrerPolicy = "no-referrer";
        frame.appendChild(previewImg);
      }

      var overlay = el("div", "comic-start-overlay");
      var card = el("div", "comic-start-card");
      var startBtn = el(
        "button",
        "btn btn-primary btn-primary--yellow btn-lg comic-start-btn"
      );
      startBtn.type = "button";
      startBtn.id = "comic-start-sound-btn";
      startBtn.appendChild(createSoundSvg(22, true));
      startBtn.appendChild(el("span", "", "소리 켜고 보기"));
      startBtn.addEventListener("click", function () {
        state.soundEnabled = true;
        state.comicStarted = true;
        syncSoundToggleButton(document.getElementById("global-sound-btn"));
        showPanel(0);
      });
      card.appendChild(startBtn);
      card.appendChild(
        el("p", "comic-start-desc", "누르면 목소리와 함께 만화가 시작돼요.")
      );
      overlay.appendChild(card);
      frame.appendChild(overlay);

      updateProgressSegments(-1, durationMs, "idle");
      syncComicHint();
    }

    activeSoundChangeHandler = function (enabled) {
      if (!isStillOnThisComic()) {
        return;
      }
      if (!state.comicStarted) {
        if (!enabled) {
          state.comicStarted = true;
          showPanel(0);
        }
        return;
      }
      syncComicHint();
      playCurrentPanel(state.comicPanelIndex);
    };

    if (hasAudio && state.soundEnabled && !state.comicStarted) {
      showStartGate();
    } else {
      state.comicStarted = true;
      var startIdx =
        state.comicPanelIndex >= 0 && state.comicPanelIndex < panels.length
          ? state.comicPanelIndex
          : 0;
      showPanel(startIdx);
    }

    return getHintText();
  }

  function renderExplainBody(value, body) {
    var exp = value.explanation || {};
    body.appendChild(createStageHeader(value, value.name));

    var layout = el("div", "explain-layout");
    var card = el("section", "explain-card");
    card.setAttribute("aria-label", value.name + " 설명");

    var fig = createMediaFigure(
      exp.imageSrc,
      exp.imageAlt || value.name + " 설명 그림",
      exp.imageIsAiGenerated
    );
    if (fig) {
      card.appendChild(fig);
    }

    card.appendChild(el("p", "explain-text", exp.text || "(설명 자리)"));

    var audio = createAudioBox(
      exp.audioSrc,
      exp.audioIsAiGenerated,
      value.name + " 설명 음성 듣기"
    );
    if (audio) {
      card.appendChild(audio);
    }

    if (hasText(exp.source)) {
      card.appendChild(el("p", "explain-source", "(" + exp.source + ")"));
    }

    layout.appendChild(card);
    body.appendChild(layout);
  }

  function makeMissionContext(value, options) {
    var opts = options || {};
    if (opts.isPreview) {
      var previewIdx = opts.valueIndex;
      return {
        isPreview: true,
        picked: state.previewPicked,
        isSolved: function () {
          return Boolean(state.previewSolved);
        },
        markSolved: function () {
          state.previewSolved = true;
          state.previewHubDone[previewIdx] = true;
        },
        isStillActive: function () {
          return (
            state.screen === "missionPreview" &&
            state.previewValueIndex === previewIdx
          );
        },
        nextButtonText: "다른 미션 고르기",
        onNext: openMissionHub,
      };
    }
    var idx = state.valueIndex;
    if (!Array.isArray(state.missionOrderPicked[idx])) {
      state.missionOrderPicked[idx] = [];
    }
    return {
      isPreview: false,
      picked: state.missionOrderPicked[idx],
      isSolved: function () {
        return Boolean(state.missionSolved[idx]);
      },
      markSolved: function () {
        state.missionSolved[idx] = true;
      },
      isStillActive: function () {
        return (
          state.screen === "value" &&
          state.step === "mission" &&
          state.valueIndex === idx
        );
      },
      nextButtonText:
        (value.mission && value.mission.nextButtonText) || "약속 보러 가기",
      onNext: function () {
        goNextFromValue(false);
      },
    };
  }

  function createMissionShell(value, mission, ctx, config) {
    var layout = el("div", "mission-sim-layout");

    // 1. '미션' 꼬리표와 제목 (중복 숫자 없이 간결하게)
    var head = el("div", "mission-sim-head");
    var headLeft = el("div", "mission-sim-head-left");
    headLeft.appendChild(el("span", "mission-tag", mission.tag || "미션"));
    headLeft.appendChild(
      el("h2", "mission-sim-title", mission.title || value.name + " 미션")
    );
    head.appendChild(headLeft);
    layout.appendChild(head);

    // 2. 상황 한 문장 + 지시 한 문장(굵고 크게)
    var promptBox = el("div", "mission-prompt");
    if (hasText(mission.situation)) {
      promptBox.appendChild(el("p", "mission-situation", mission.situation));
    }
    if (hasText(mission.instruction)) {
      promptBox.appendChild(el("p", "mission-instruction", mission.instruction));
    }
    layout.appendChild(promptBox);

    // 3. 조작 화면: 진짜 디벗 태블릿처럼 보이는 카드 하나
    var device = el("section", "mission-device");
    device.setAttribute("aria-label", mission.screenTitle || "디벗 조작 화면");

    var bezelDot = el("span", "mission-device-dot");
    bezelDot.setAttribute("aria-hidden", "true");
    device.appendChild(bezelDot);

    var screenClass = "mission-device-screen";
    if (config && config.screenModifier) {
      screenClass += " " + config.screenModifier;
    }
    var screen = el("div", screenClass);

    var appBar = el("div", "mission-appbar");
    var appBarTitle = el("div", "mission-appbar-title");
    appBarTitle.appendChild(
      el("span", "mission-appbar-icon", mission.icon || "📋")
    );
    appBarTitle.appendChild(
      el("span", "", mission.screenTitle || "디벗 화면")
    );
    appBar.appendChild(appBarTitle);

    var progressWrap = el("div", "mission-step-pills");
    progressWrap.setAttribute("aria-hidden", "true");
    appBar.appendChild(progressWrap);
    screen.appendChild(appBar);

    var stepPills = [];
    var remainCaption = null;
    if (config && config.progressStyle === "order") {
      progressWrap.appendChild(el("span", "mission-step-caption", "순서"));
      for (var s = 1; s <= config.goalCount; s += 1) {
        var pill = el("span", "mission-step-pill", String(s));
        progressWrap.appendChild(pill);
        stepPills.push(pill);
        if (s < config.goalCount) {
          progressWrap.appendChild(el("span", "mission-step-arrow", "→"));
        }
      }
    } else if (config && config.goalCount > 0) {
      remainCaption = el(
        "span",
        "mission-step-caption",
        config.goalCount + "개 남음"
      );
      progressWrap.appendChild(remainCaption);
      for (var c = 1; c <= config.goalCount; c += 1) {
        var pip = el("span", "mission-step-pip");
        progressWrap.appendChild(pip);
        stepPills.push(pip);
      }
    }

    function syncProgress(doneCount) {
      var goal = (config && config.goalCount) || 0;
      if (config && config.progressStyle === "order") {
        stepPills.forEach(function (pillNode, pIdx) {
          var stepNum = pIdx + 1;
          pillNode.className = "mission-step-pill";
          if (stepNum <= doneCount) {
            pillNode.className = "mission-step-pill is-done";
          } else if (stepNum === doneCount + 1) {
            pillNode.className = "mission-step-pill is-current";
          }
        });
      } else {
        var left = Math.max(0, goal - doneCount);
        if (remainCaption) {
          remainCaption.textContent = left === 0 ? "완료" : left + "개 남음";
        }
        stepPills.forEach(function (pipNode, pIdx) {
          pipNode.className =
            pIdx < doneCount ? "mission-step-pip is-done" : "mission-step-pip";
        });
      }
    }

    // 4. 결과 칸: 진행 안내 / 힌트 / 완료 + [약속 보러 가기](또는 [다른 미션 고르기])
    var resultBox = el("div", "mission-result");
    resultBox.setAttribute("role", "status");
    resultBox.setAttribute("aria-live", "polite");

    function renderResult(mode, idleText, idleBadgeText) {
      resultBox.textContent = "";
      resultBox.className = "mission-result";
      var footerHint = document.getElementById("value-footer-hint");

      if (mode === "done" || ctx.isSolved()) {
        screen.classList.add("is-mission-done");
        resultBox.className = "mission-result is-correct";
        var okIcon = el("span", "feedback-icon feedback-icon--ok");
        okIcon.appendChild(createCheckSvg(16, INK));
        resultBox.appendChild(okIcon);

        var doneCopy = el("div", "mission-result-copy");
        doneCopy.appendChild(
          el("p", "mission-result-title", mission.completeTitle || "미션 완료!")
        );
        if (hasText(mission.takeaway)) {
          doneCopy.appendChild(el("p", "mission-result-text", mission.takeaway));
        }
        resultBox.appendChild(doneCopy);

        var goBtn = el(
          "button",
          "btn btn-primary mission-next-btn",
          ctx.nextButtonText
        );
        goBtn.type = "button";
        goBtn.id = "mission-go-pledge-btn";
        goBtn.addEventListener("click", ctx.onNext);
        resultBox.appendChild(goBtn);

        if (footerHint && !ctx.isPreview) {
          footerHint.textContent = "";
        }
        return;
      }

      if (mode === "wrong") {
        resultBox.className = "mission-result is-wrong";
        var warnIcon = el("span", "feedback-icon feedback-icon--warn");
        warnIcon.appendChild(createCrossSvg(16, "#FFFFFF"));
        resultBox.appendChild(warnIcon);
        var wrongCopy = el("div", "mission-result-copy");
        wrongCopy.appendChild(
          el(
            "p",
            "mission-result-text mission-result-text--hint",
            mission.hint || "조금 더 생각해 보고 다시 눌러 보세요."
          )
        );
        resultBox.appendChild(wrongCopy);
        return;
      }

      resultBox.className = "mission-result is-idle";
      if (hasText(idleBadgeText)) {
        resultBox.appendChild(el("span", "mission-next-badge", idleBadgeText));
      }
      resultBox.appendChild(el("p", "mission-result-text", idleText || ""));
    }

    var wrongResetTimers = {};
    function triggerShake(key, targetNode, onStart, onEnd) {
      if (wrongResetTimers[key]) {
        window.clearTimeout(wrongResetTimers[key]);
        wrongResetTimers[key] = null;
      }
      targetNode.classList.remove("is-wrong");
      void targetNode.offsetWidth;
      targetNode.classList.add("is-wrong");
      if (typeof onStart === "function") {
        onStart();
      }
      renderResult("wrong");
      wrongResetTimers[key] = schedule(function () {
        wrongResetTimers[key] = null;
        if (!ctx.isStillActive()) {
          return;
        }
        targetNode.classList.remove("is-wrong");
        if (typeof onEnd === "function") {
          onEnd();
        }
      }, 800);
    }

    function clearShakeTimer(key) {
      if (wrongResetTimers[key]) {
        window.clearTimeout(wrongResetTimers[key]);
        wrongResetTimers[key] = null;
      }
    }

    function finishMount(body) {
      device.appendChild(screen);
      layout.appendChild(device);
      layout.appendChild(resultBox);
      body.appendChild(layout);
    }

    return {
      screen: screen,
      syncProgress: syncProgress,
      renderResult: renderResult,
      triggerShake: triggerShake,
      clearShakeTimer: clearShakeTimer,
      finishMount: finishMount,
    };
  }

  function renderOrderMissionBody(value, body, ctx) {
    var mission = value.mission || {};
    var items = Array.isArray(mission.items) ? mission.items : [];
    var total = items.length;
    var picked = ctx.picked;

    var shell = createMissionShell(value, mission, ctx, {
      progressStyle: "order",
      goalCount: total,
    });

    var memoGrid = el("div", "mission-order-grid");
    memoGrid.setAttribute("role", "group");
    memoGrid.setAttribute("aria-label", "순서대로 누를 할 일 목록");

    function showIdle() {
      var nextNum = picked.length + 1;
      var msg =
        picked.length === 0
          ? "지금은 1번째로 할 일을 눌러 보세요."
          : "잘했어요! 이제 " + nextNum + "번째로 할 일을 눌러 보세요.";
      shell.renderResult("idle", msg, String(nextNum));
    }

    function applyButtonState(entry, justPicked) {
      var pos = picked.indexOf(entry.item.id);
      var isPicked = pos >= 0;
      entry.btn.className = "mission-order-btn";
      if (isPicked) {
        entry.btn.classList.add("is-correct");
        if (justPicked) {
          entry.btn.classList.add("is-just-picked");
        }
      }
      entry.btn.disabled = isPicked;
      entry.btn.setAttribute("aria-pressed", isPicked ? "true" : "false");
      entry.btn.setAttribute(
        "aria-label",
        entry.item.text + (isPicked ? " (" + (pos + 1) + "번째로 선택됨)" : "")
      );
      entry.numBox.textContent = isPicked ? String(pos + 1) : "?";
    }

    items.forEach(function (item) {
      var btn = el("button", "mission-order-btn");
      btn.type = "button";
      btn.setAttribute("data-item-id", item.id);

      var numBox = el("span", "mission-order-num", "?");
      numBox.setAttribute("aria-hidden", "true");
      btn.appendChild(numBox);

      var emojiEl = el("span", "mission-order-emoji", item.emoji || "📌");
      emojiEl.setAttribute("aria-hidden", "true");
      btn.appendChild(emojiEl);

      btn.appendChild(el("span", "mission-order-text", item.text || ""));

      var entry = { item: item, btn: btn, numBox: numBox };
      applyButtonState(entry, false);

      btn.addEventListener("click", function () {
        if (ctx.isSolved() || picked.indexOf(item.id) >= 0) {
          return;
        }
        if (item.order === picked.length + 1) {
          shell.clearShakeTimer(item.id);
          picked.push(item.id);
          applyButtonState(entry, true);
          shell.syncProgress(picked.length);
          if (picked.length >= total) {
            ctx.markSolved();
            shell.renderResult("done");
          } else {
            showIdle();
          }
        } else {
          shell.triggerShake(
            item.id,
            entry.btn,
            function () {
              entry.numBox.textContent = "";
              entry.numBox.appendChild(createCrossSvg(18, "#FFFFFF"));
            },
            function () {
              if (picked.indexOf(item.id) < 0) {
                entry.numBox.textContent = "?";
              }
            }
          );
        }
      });

      memoGrid.appendChild(btn);
    });

    shell.screen.appendChild(memoGrid);
    if (picked.length >= total && total > 0) {
      ctx.markSolved();
    }
    shell.syncProgress(picked.length);
    if (ctx.isSolved()) {
      shell.renderResult("done");
    } else {
      showIdle();
    }
    shell.finishMount(body);
    return ctx.isSolved();
  }

  function renderDismissMissionBody(value, body, ctx) {
    var mission = value.mission || {};
    var items = Array.isArray(mission.items) ? mission.items : [];
    var goal = items.filter(function (it) {
      return Boolean(it.target);
    }).length;
    var picked = ctx.picked;

    var shell = createMissionShell(value, mission, ctx, {
      progressStyle: "count",
      goalCount: goal,
      screenModifier: "mission-device-screen--notif",
    });

    var list = el("div", "mission-card-wrap mission-notif-wrap");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", "도착한 알림 목록");

    var emptyNotice = el(
      "p",
      "mission-notif-kept-note",
      "수학 공부에 꼭 필요한 알림만 깔끔하게 남았어요!"
    );

    function showIdle() {
      var left = Math.max(0, goal - picked.length);
      var msg =
        picked.length === 0
          ? "지금 수학 공부와 상관없는 알림 " + goal + "개의 ✕를 눌러 닫아 보세요."
          : "잘했어요! 이제 닫을 알림이 " + left + "개 남았어요.";
      shell.renderResult("idle", msg, String(left));
    }

    function syncKeptNote() {
      var done = ctx.isSolved();
      emptyNotice.hidden = !done;
    }

    var closeButtons = [];
    items.forEach(function (item) {
      var isClosed = picked.indexOf(item.id) >= 0;
      var card = el("div", "mission-notif-card");
      card.setAttribute("data-item-id", item.id);
      if (isClosed) {
        card.classList.add("is-dismissed");
      }

      var emojiEl = el("span", "mission-item-emoji", item.emoji || "🔔");
      emojiEl.setAttribute("aria-hidden", "true");
      card.appendChild(emojiEl);

      card.appendChild(el("span", "mission-item-text", item.text || ""));

      var closeBtn = el("button", "mission-notif-close", "✕");
      closeBtn.type = "button";
      closeBtn.setAttribute("data-close-id", item.id);
      closeBtn.setAttribute("aria-label", (item.text || "알림") + " 닫기");
      closeBtn.disabled = isClosed || ctx.isSolved();
      closeButtons.push(closeBtn);
      closeBtn.addEventListener("click", function () {
        if (ctx.isSolved() || picked.indexOf(item.id) >= 0) {
          return;
        }
        if (item.target) {
          shell.clearShakeTimer(item.id);
          picked.push(item.id);
          card.classList.remove("is-wrong");
          card.classList.add("is-dismissed");
          closeBtn.disabled = true;
          shell.syncProgress(picked.length);
          if (picked.length >= goal) {
            ctx.markSolved();
            closeButtons.forEach(function (b) {
              b.disabled = true;
            });
            syncKeptNote();
            shell.renderResult("done");
          } else {
            showIdle();
          }
        } else {
          shell.triggerShake(item.id, card);
        }
      });
      card.appendChild(closeBtn);
      list.appendChild(card);
    });

    shell.screen.appendChild(list);
    shell.screen.appendChild(emptyNotice);
    if (picked.length >= goal && goal > 0) {
      ctx.markSolved();
    }
    syncKeptNote();
    shell.syncProgress(picked.length);
    if (ctx.isSolved()) {
      closeButtons.forEach(function (b) {
        b.disabled = true;
      });
      shell.renderResult("done");
    } else {
      showIdle();
    }
    shell.finishMount(body);
    return ctx.isSolved();
  }

  function renderRephraseMissionBody(value, body, ctx) {
    var mission = value.mission || {};
    var items = Array.isArray(mission.items) ? mission.items : [];
    var goal = items.filter(function (it) {
      return Boolean(it.target);
    }).length;
    var picked = ctx.picked;

    var shell = createMissionShell(value, mission, ctx, {
      progressStyle: "count",
      goalCount: goal,
      screenModifier: "mission-device-screen--chat",
    });

    var wrap = el("div", "mission-card-wrap mission-chat-wrap");
    wrap.setAttribute("role", "group");
    wrap.setAttribute("aria-label", "모둠 채팅방 말풍선 목록");

    function showIdle() {
      var left = Math.max(0, goal - picked.length);
      var msg =
        picked.length === 0
          ? "친절한 말로 바꿀 말풍선 " + goal + "개를 찾아 눌러 보세요."
          : "잘했어요! 이제 바꿀 말풍선이 " + left + "개 남았어요.";
      shell.renderResult("idle", msg, String(left));
    }

    function applyChatState(btn, textNode, tagNode, item, justChanged) {
      var isChanged = picked.indexOf(item.id) >= 0;
      btn.className = "mission-chat-btn";
      if (isChanged) {
        btn.classList.add("is-correct");
        if (justChanged) {
          btn.classList.add("is-just-picked");
        }
      }
      btn.disabled = isChanged;
      btn.setAttribute("aria-pressed", isChanged ? "true" : "false");
      textNode.textContent = isChanged ? item.afterText || item.text : item.text;
      tagNode.hidden = !isChanged;
    }

    items.forEach(function (item) {
      var btn = el("button", "mission-chat-btn");
      btn.type = "button";
      btn.setAttribute("data-item-id", item.id);

      var avatar = el("span", "mission-chat-avatar", item.emoji || "💬");
      avatar.setAttribute("aria-hidden", "true");
      btn.appendChild(avatar);

      var bubble = el("span", "mission-chat-bubble");
      var textNode = el("span", "mission-item-text", item.text || "");
      bubble.appendChild(textNode);

      var tagNode = el("span", "mission-changed-tag", "✓ 따뜻하게 바꿈");
      tagNode.hidden = true;
      bubble.appendChild(tagNode);

      btn.appendChild(bubble);
      applyChatState(btn, textNode, tagNode, item, false);

      btn.addEventListener("click", function () {
        if (ctx.isSolved() || picked.indexOf(item.id) >= 0) {
          return;
        }
        if (item.target) {
          shell.clearShakeTimer(item.id);
          picked.push(item.id);
          applyChatState(btn, textNode, tagNode, item, true);
          shell.syncProgress(picked.length);
          if (picked.length >= goal) {
            ctx.markSolved();
            shell.renderResult("done");
          } else {
            showIdle();
          }
        } else {
          shell.triggerShake(item.id, btn);
        }
      });

      wrap.appendChild(btn);
    });

    shell.screen.appendChild(wrap);
    if (picked.length >= goal && goal > 0) {
      ctx.markSolved();
    }
    shell.syncProgress(picked.length);
    if (ctx.isSolved()) {
      shell.renderResult("done");
    } else {
      showIdle();
    }
    shell.finishMount(body);
    return ctx.isSolved();
  }

  function renderMaskMissionBody(value, body, ctx) {
    var mission = value.mission || {};
    var items = Array.isArray(mission.items) ? mission.items : [];
    var goal = items.filter(function (it) {
      return Boolean(it.target);
    }).length;
    var picked = ctx.picked;

    var shell = createMissionShell(value, mission, ctx, {
      progressStyle: "count",
      goalCount: goal,
      screenModifier: "mission-device-screen--post",
    });

    var composer = el("div", "mission-post-composer");

    var metaBar = el("div", "mission-post-meta");
    metaBar.appendChild(
      el(
        "span",
        "mission-post-subject",
        "제목: " + (mission.postTitle || "궁금해요")
      )
    );
    metaBar.appendChild(
      el("span", "mission-post-scope", mission.visibilityLabel || "전체 공개")
    );
    composer.appendChild(metaBar);

    var paper = el("p", "mission-post-paper");
    paper.setAttribute("role", "group");
    paper.setAttribute("aria-label", "공개 게시판에 올릴 글");

    function showIdle() {
      var left = Math.max(0, goal - picked.length);
      var msg =
        picked.length === 0
          ? "가려야 할 정보 " + goal + "개를 글 속에서 찾아 눌러 보세요."
          : "잘했어요! 이제 가릴 정보가 " + left + "개 남았어요.";
      shell.renderResult("idle", msg, String(left));
    }

    function applyChipState(chip, item, justMasked) {
      var isMasked = picked.indexOf(item.id) >= 0;
      chip.className = "mission-mask-chip";
      chip.textContent = "";
      if (isMasked) {
        chip.classList.add("is-correct");
        if (justMasked) {
          chip.classList.add("is-just-picked");
        }
        chip.appendChild(el("span", "", item.maskedText || "🔒 가려짐"));
        chip.setAttribute("aria-label", item.text + " 가려짐");
      } else {
        var em = el("span", "mission-mask-emoji", item.emoji || "🔹");
        em.setAttribute("aria-hidden", "true");
        chip.appendChild(em);
        chip.appendChild(el("span", "", item.text || ""));
        chip.setAttribute("aria-label", item.text + " (누르면 가리기)");
      }
      chip.disabled = isMasked;
      chip.setAttribute("aria-pressed", isMasked ? "true" : "false");
    }

    items.forEach(function (item) {
      if (item.before) {
        paper.appendChild(document.createTextNode(item.before));
      }
      var chip = el("button", "mission-mask-chip");
      chip.type = "button";
      chip.setAttribute("data-item-id", item.id);
      applyChipState(chip, item, false);

      chip.addEventListener("click", function () {
        if (ctx.isSolved() || picked.indexOf(item.id) >= 0) {
          return;
        }
        if (item.target) {
          shell.clearShakeTimer(item.id);
          picked.push(item.id);
          applyChipState(chip, item, true);
          shell.syncProgress(picked.length);
          if (picked.length >= goal) {
            ctx.markSolved();
            shell.renderResult("done");
          } else {
            showIdle();
          }
        } else {
          shell.triggerShake(item.id, chip);
        }
      });

      paper.appendChild(chip);
      if (item.after) {
        paper.appendChild(document.createTextNode(item.after));
      }
    });

    composer.appendChild(paper);
    shell.screen.appendChild(composer);
    if (picked.length >= goal && goal > 0) {
      ctx.markSolved();
    }
    shell.syncProgress(picked.length);
    if (ctx.isSolved()) {
      shell.renderResult("done");
    } else {
      showIdle();
    }
    shell.finishMount(body);
    return ctx.isSolved();
  }

  function renderStickerMissionBody(value, body, ctx) {
    var mission = value.mission || {};
    var items = Array.isArray(mission.items) ? mission.items : [];
    var goal = items.filter(function (it) {
      return Boolean(it.target);
    }).length;
    var picked = ctx.picked;

    var shell = createMissionShell(value, mission, ctx, {
      progressStyle: "count",
      goalCount: goal,
      screenModifier: "mission-device-screen--slide",
    });

    var slideWrap = el("div", "mission-card-wrap mission-slide-wrap");
    slideWrap.setAttribute("role", "group");
    slideWrap.setAttribute("aria-label", "발표 자료 카드 목록");

    function showIdle() {
      var left = Math.max(0, goal - picked.length);
      var msg =
        picked.length === 0
          ? "'출처' 스티커를 붙일 자료 " + goal + "개를 찾아 눌러 보세요."
          : "잘했어요! 이제 스티커를 붙일 자료가 " + left + "개 남았어요.";
      shell.renderResult("idle", msg, String(left));
    }

    function applySlideState(btn, slotNode, item, justStamped) {
      var isStamped = picked.indexOf(item.id) >= 0;
      btn.className = "mission-slide-btn";
      if (isStamped) {
        btn.classList.add("is-correct");
        if (justStamped) {
          btn.classList.add("is-just-picked");
        }
        slotNode.className = "mission-sticker-stamp";
        slotNode.textContent = item.stickerText || "🏷️ 출처 표시";
      } else {
        slotNode.className = "mission-sticker-slot";
        slotNode.textContent = "+ 출처";
      }
      btn.disabled = isStamped;
      btn.setAttribute("aria-pressed", isStamped ? "true" : "false");
    }

    items.forEach(function (item) {
      var btn = el("button", "mission-slide-btn");
      btn.type = "button";
      btn.setAttribute("data-item-id", item.id);

      var emojiEl = el("span", "mission-item-emoji", item.emoji || "📄");
      emojiEl.setAttribute("aria-hidden", "true");
      btn.appendChild(emojiEl);

      var content = el("span", "mission-slide-copy");
      content.appendChild(el("span", "mission-item-text", item.text || ""));
      var slotNode = el("span", "mission-sticker-slot", "+ 출처");
      content.appendChild(slotNode);
      btn.appendChild(content);

      applySlideState(btn, slotNode, item, false);

      btn.addEventListener("click", function () {
        if (ctx.isSolved() || picked.indexOf(item.id) >= 0) {
          return;
        }
        if (item.target) {
          shell.clearShakeTimer(item.id);
          picked.push(item.id);
          applySlideState(btn, slotNode, item, true);
          shell.syncProgress(picked.length);
          if (picked.length >= goal) {
            ctx.markSolved();
            shell.renderResult("done");
          } else {
            showIdle();
          }
        } else {
          shell.triggerShake(item.id, btn);
        }
      });

      slideWrap.appendChild(btn);
    });

    shell.screen.appendChild(slideWrap);
    if (picked.length >= goal && goal > 0) {
      ctx.markSolved();
    }
    shell.syncProgress(picked.length);
    if (ctx.isSolved()) {
      shell.renderResult("done");
    } else {
      showIdle();
    }
    shell.finishMount(body);
    return ctx.isSolved();
  }

  function renderMissionBody(value, body, options) {
    if (isInteractiveMission(value)) {
      var ctx = makeMissionContext(value, options);
      var mType = value.mission.type;
      if (mType === "order") {
        return renderOrderMissionBody(value, body, ctx);
      }
      if (mType === "dismiss") {
        return renderDismissMissionBody(value, body, ctx);
      }
      if (mType === "rephrase") {
        return renderRephraseMissionBody(value, body, ctx);
      }
      if (mType === "mask") {
        return renderMaskMissionBody(value, body, ctx);
      }
      if (mType === "sticker") {
        return renderStickerMissionBody(value, body, ctx);
      }
    }

    var idx = state.valueIndex;
    var mission = value.mission || {};
    var selected = state.missionSelected[idx];
    var solved = state.missionSolved[idx];

    body.appendChild(createStageHeader(value, value.name + " 상황 미션"));

    var layout = el("div", "mission-layout");

    var qBox = el("section", "mission-question-box");
    qBox.appendChild(el("p", "mission-question", mission.question));

    var fig = createMediaFigure(
      mission.imageSrc,
      mission.imageAlt || value.name + " 미션 그림",
      mission.imageIsAiGenerated
    );
    if (fig) {
      qBox.appendChild(fig);
    }

    var audio = createAudioBox(
      mission.audioSrc,
      mission.audioIsAiGenerated,
      value.name + " 미션 음성 듣기"
    );
    if (audio) {
      qBox.appendChild(audio);
    }

    layout.appendChild(qBox);

    var choicesWrap = el("div", "mission-choices");
    var choices = Array.isArray(mission.choices) ? mission.choices : [];
    choices.forEach(function (choiceText, cIdx) {
      var btnClass = "mission-choice-btn";
      if (selected === cIdx) {
        btnClass += cIdx === mission.answerIndex ? " is-correct" : " is-wrong";
      }
      var btn = el("button", btnClass);
      btn.type = "button";
      btn.setAttribute("aria-pressed", selected === cIdx ? "true" : "false");
      btn.appendChild(el("span", "mission-choice-num", String(cIdx + 1)));
      btn.appendChild(el("span", "", choiceText));
      btn.addEventListener("click", function () {
        state.missionSelected[idx] = cIdx;
        state.missionSolved[idx] = cIdx === mission.answerIndex;
        render();
      });
      choicesWrap.appendChild(btn);
    });
    layout.appendChild(choicesWrap);

    if (selected !== null) {
      var isCorrect = selected === mission.answerIndex;
      var fb = el(
        "div",
        "mission-feedback " + (isCorrect ? "is-correct" : "is-wrong")
      );
      fb.setAttribute("role", "status");
      var iconBox = el(
        "span",
        "feedback-icon " + (isCorrect ? "feedback-icon--ok" : "feedback-icon--warn")
      );
      iconBox.appendChild(isCorrect ? createCheckSvg(16, INK) : createCrossSvg(16, "#FFFFFF"));
      fb.appendChild(iconBox);

      var msg = isCorrect
        ? mission.feedbackCorrect || "잘 골랐어요! 다음 단계로 넘어가요."
        : mission.feedbackWrong || "조금 더 생각해 보고 다시 골라 볼까요?";
      if (isCorrect && hasText(mission.source)) {
        msg += " (" + mission.source + ")";
      }
      fb.appendChild(el("span", "", msg));
      layout.appendChild(fb);
    }

    body.appendChild(layout);
    return solved;
  }

  function renderPledgeBody(value, body) {
    var idx = state.valueIndex;
    var pledges = Array.isArray(value.pledges) ? value.pledges : [];
    var row = state.checked[idx];
    var doneCount = row.filter(Boolean).length;

    body.appendChild(
      createStageHeader(
        value,
        value.name + " 약속 체크",
        doneCount + " / " + pledges.length + " 확인"
      )
    );

    var list = el("div", "pledge-list");
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", value.name + " 약속 목록");

    pledges.forEach(function (pledge, pIdx) {
      var isChecked = Boolean(row[pIdx]);
      var item = el("button", isChecked ? "pledge-item is-checked" : "pledge-item");
      item.type = "button";
      item.setAttribute("role", "checkbox");
      item.setAttribute("aria-checked", isChecked ? "true" : "false");

      var box = el("span", "pledge-checkbox");
      if (isChecked) {
        box.appendChild(createCheckSvg(22, INK));
      }
      item.appendChild(box);

      var textWrap = el("span", "pledge-text-wrap");
      textWrap.appendChild(
        el("span", "pledge-text", pIdx + 1 + ". " + (pledge.text || "(약속 자리)"))
      );
      if (hasText(pledge.source)) {
        textWrap.appendChild(el("span", "pledge-source", "(" + pledge.source + ")"));
      }
      item.appendChild(textWrap);

      item.addEventListener("click", function () {
        state.checked[idx][pIdx] = !state.checked[idx][pIdx];
        render();
      });

      list.appendChild(item);
    });

    body.appendChild(list);
    return pledges.length > 0 && doneCount === pledges.length;
  }

  function handleGachaSpin() {
    if (state.gachaPhase !== "ready") {
      return;
    }
    var idx = state.valueIndex;

    if (prefersReducedMotion()) {
      state.collected[idx] = true;
      state.justEarnedIndex = idx;
      state.gachaPhase = "opened";
      render();
      return;
    }

    state.gachaPhase = "spinning";
    var stage = document.getElementById("gacha-stage");
    var machineBtn = document.getElementById("gacha-machine-btn");
    var spinBtn = document.getElementById("gacha-spin-btn");
    if (stage) {
      stage.classList.add("is-spinning");
    }
    if (machineBtn) {
      machineBtn.disabled = true;
    }
    if (spinBtn) {
      spinBtn.disabled = true;
      spinBtn.textContent = "돌리는 중...";
    }

    schedule(function () {
      state.gachaPhase = "opening";
      render();

      schedule(function () {
        state.collected[idx] = true;
        state.justEarnedIndex = idx;
        state.gachaPhase = "opened";
        render();
      }, 480);
    }, 780);
  }

  function renderGachaBody(value, body) {
    var idx = state.valueIndex;
    var badgeLabel = (value.badge && value.badge.label) || value.name;
    var phase = state.collected[idx] && state.gachaPhase !== "opening"
      ? "opened"
      : state.gachaPhase;

    body.appendChild(
      createStageHeader(
        value,
        value.name + " 키링 참 뽑기",
        getCollectedCount() + " / " + CONTENT.values.length
      )
    );

    var grid = el("div", "gacha-grid");
    var stage = el(
      "div",
      phase === "spinning" ? "gacha-stage is-spinning" : "gacha-stage"
    );
    stage.id = "gacha-stage";

    if (phase === "ready" || phase === "spinning") {
      var machineBtn = el("button", "gacha-machine-btn");
      machineBtn.type = "button";
      machineBtn.id = "gacha-machine-btn";
      machineBtn.disabled = phase === "spinning";
      machineBtn.setAttribute(
        "aria-label",
        badgeLabel + " 키링 참 뽑기 기계 손잡이 돌리기"
      );
      machineBtn.appendChild(
        createGachaMachineSvg(value.color, "gacha-machine-svg", value.color)
      );
      machineBtn.addEventListener("click", handleGachaSpin);
      stage.appendChild(machineBtn);
    } else {
      var revealClass = "capsule-reveal";
      if (phase === "opening") {
        revealClass += " is-opening";
      } else if (phase === "opened") {
        revealClass += " is-opened";
        if (state.justEarnedIndex === idx) {
          revealClass += " is-freshly-opened";
        }
      }
      var reveal = el("div", revealClass);
      var dropWrap = el("div", "capsule-drop-wrap");

      var s1 = el("span", "sparkle sparkle--1");
      s1.appendChild(createSparkleSvg(28, "#E9C14C"));
      var s2 = el("span", "sparkle sparkle--2");
      s2.appendChild(createSparkleSvg(24, "#F07CA8"));
      var s3 = el("span", "sparkle sparkle--3");
      s3.appendChild(createSparkleSvg(22, "#7798E6"));
      dropWrap.appendChild(s1);
      dropWrap.appendChild(s2);
      dropWrap.appendChild(s3);

      dropWrap.appendChild(el("div", "capsule-half capsule-half--top"));
      dropWrap.appendChild(el("div", "capsule-half capsule-half--bottom"));

      var pop = el("div", "capsule-badge-pop");
      pop.appendChild(
        createBadgeNode(value, { unlocked: true, size: "lg", hideCredit: true })
      );
      dropWrap.appendChild(pop);

      reveal.appendChild(dropWrap);
      if (value.badge && hasText(value.badge.src) && value.badge.isAiGenerated) {
        reveal.appendChild(
          createAiCredit(getBadgeCreditText(value.badge), "capsule-ai-credit")
        );
      }
      stage.appendChild(reveal);
    }

    grid.appendChild(stage);

    var pledgeTotal = Array.isArray(value.pledges) ? value.pledges.length : 0;
    var panel = el("section", "gacha-panel");
    if (phase === "ready" || phase === "spinning") {
      panel.appendChild(
        el("h3", "gacha-title", "약속 " + pledgeTotal + "개를 모두 확인했어요!")
      );
      panel.appendChild(
        el(
          "p",
          "gacha-desc",
          "아래 버튼이나 뽑기 기계를 눌러 '" +
            badgeLabel +
            "' 키링 참을 뽑아 내 디벗 고리에 달아 보세요."
        )
      );
      var spinBtn = el(
        "button",
        "btn btn-primary btn-primary--yellow btn-lg",
        phase === "spinning" ? "돌리는 중..." : "손잡이 돌리기"
      );
      spinBtn.type = "button";
      spinBtn.id = "gacha-spin-btn";
      spinBtn.disabled = phase === "spinning";
      spinBtn.addEventListener("click", handleGachaSpin);
      panel.appendChild(spinBtn);
    } else if (phase === "opening") {
      panel.appendChild(el("h3", "gacha-title", "캡슐이 열리고 있어요!"));
      panel.appendChild(el("p", "gacha-desc", "잠시만 기다려 주세요..."));
    } else {
      panel.appendChild(
        el("h3", "gacha-title", "축하해요! '" + badgeLabel + "' 키링 참을 달았어요!")
      );
      panel.appendChild(
        el(
          "p",
          "gacha-desc",
          getCollectedCount() === CONTENT.values.length
            ? "키링 참 " +
                CONTENT.values.length +
                "개를 모두 달아 약속 키링을 완성했어요! 아래 '다짐서 만들기' 버튼을 눌러 이름과 서명을 넣어 보세요."
            : "아래 내 디벗 키링 고리에 참이 달렸어요. '다른 가치 고르기' 버튼을 눌러 공방으로 돌아가 볼까요?"
        )
      );
      panel.appendChild(
        el(
          "p",
          "gacha-count",
          "모은 키링 참: " + getCollectedCount() + " / " + CONTENT.values.length + "개"
        )
      );
    }

    grid.appendChild(panel);
    body.appendChild(grid);
  }

  function renderValueScreen() {
    var value = CONTENT.values[state.valueIndex];
    var steps = getActiveSteps(value);
    var stepPos = steps.indexOf(state.step);
    if (stepPos < 0) {
      state.step = steps[0];
      stepPos = 0;
    }

    var win = el("main", "retro-window");
    var progress = createPixelProgress(
      steps.length,
      stepPos,
      STEP_LABELS[state.step] + " " + (stepPos + 1) + "/" + steps.length
    );
    win.appendChild(
      createTitleBar(value.order + ". " + value.name, progress, true)
    );

    var isSimMission = state.step === "mission" && isInteractiveMission(value);
    var bodyClass = "window-body";
    if (state.step === "comic") {
      bodyClass = "window-body window-body--comic";
    } else if (isSimMission) {
      bodyClass = "window-body window-body--mission";
    }
    var body = el("div", bodyClass);
    var canProceed = true;
    var hintText = "";

    if (state.step === "comic") {
      hintText =
        renderComicBody(value, body) ||
        "만화가 끝나면 설명 화면으로 자동으로 넘어가요.";
      canProceed = false;
    } else if (state.step === "explain") {
      renderExplainBody(value, body);
    } else if (state.step === "mission") {
      canProceed = renderMissionBody(value, body);
      if (!canProceed) {
        hintText = isSimMission
          ? "미션을 끝내야 약속으로 넘어갈 수 있어요."
          : "알맞은 보기를 골라 주세요.";
      }
    } else if (state.step === "pledge") {
      canProceed = renderPledgeBody(value, body);
      if (!canProceed) {
        var totalPledges = Array.isArray(value.pledges) ? value.pledges.length : 0;
        hintText =
          "약속 " + totalPledges + "개를 모두 체크해야 키링 참을 뽑을 수 있어요.";
      }
    } else if (state.step === "gacha") {
      renderGachaBody(value, body);
      canProceed = state.collected[state.valueIndex];
      if (!canProceed) {
        hintText = "손잡이를 돌려 키링 참을 뽑아 주세요.";
      }
    }

    win.appendChild(body);

    // 하단 이동 바
    var footer = el(
      "footer",
      isSimMission ? "window-footer window-footer--mission" : "window-footer"
    );
    var prevBtn = el("button", "btn", "이전");
    prevBtn.type = "button";
    prevBtn.disabled =
      state.step === "gacha" &&
      (state.gachaPhase === "spinning" || state.gachaPhase === "opening");
    prevBtn.addEventListener("click", goPrevFromValue);
    footer.appendChild(prevBtn);

    if (hintText) {
      var footerHintEl = el("p", "footer-hint", hintText);
      footerHintEl.id = "value-footer-hint";
      footer.appendChild(footerHintEl);
    } else {
      footer.appendChild(el("span", ""));
    }

    var nextStep = stepPos < steps.length - 1 ? steps[stepPos + 1] : null;
    if (isSimMission) {
      var footerSpacer = el("span", "footer-spacer");
      footerSpacer.setAttribute("aria-hidden", "true");
      footer.appendChild(footerSpacer);
    } else {
      var nextLabel = "다음";
      if (state.step === "comic") {
        nextLabel = "자동 진행 중";
      } else if (nextStep === "mission") {
        nextLabel = "상황 미션 하러 가기";
      } else if (nextStep === "pledge") {
        nextLabel = "약속 체크하러 가기";
      } else if (nextStep === "gacha") {
        nextLabel = state.collected[state.valueIndex]
          ? "키링 참 보기"
          : "키링 참 뽑으러 가기";
      } else if (!nextStep) {
        nextLabel =
          getCollectedCount() === CONTENT.values.length
            ? "다짐서 만들기"
            : "다른 가치 고르기";
      }

      var nextBtn = el("button", "btn btn-primary", nextLabel);
      nextBtn.type = "button";
      nextBtn.disabled = !canProceed;
      nextBtn.addEventListener("click", function () {
        goNextFromValue(false);
      });
      footer.appendChild(nextBtn);
    }

    win.appendChild(footer);
    return win;
  }

  /* --------------------------------------------------------------------------
     화면 3-1: 다짐서 작성 (이름 + 서명 캔버스)
     -------------------------------------------------------------------------- */
  function setupSignaturePad(canvas, placeholderEl, onChange) {
    var ctx = canvas.getContext("2d");
    if (!ctx) {
      return { clear: function () {} };
    }

    var drawing = false;
    var hasStroke = Boolean(state.signatureDataUrl);
    var lastX = 0;
    var lastY = 0;

    function configureStroke() {
      ctx.strokeStyle = INK;
      ctx.fillStyle = INK;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }

    function redrawFromDataUrl(dataUrl) {
      if (!dataUrl) {
        return;
      }
      var rect = canvas.getBoundingClientRect();
      var img = new Image();
      img.onload = function () {
        ctx.clearRect(0, 0, rect.width, rect.height);
        var scale = Math.min(rect.width / img.width, rect.height / img.height);
        var drawW = img.width * scale;
        var drawH = img.height * scale;
        var drawX = (rect.width - drawW) / 2;
        var drawY = (rect.height - drawH) / 2;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      };
      img.src = dataUrl;
    }

    function resizeCanvas() {
      var rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) {
        return;
      }
      var snapshot = hasStroke ? canvas.toDataURL("image/png") : state.signatureDataUrl;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      configureStroke();
      if (snapshot && hasStroke) {
        redrawFromDataUrl(snapshot);
      }
    }

    function getPoint(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ev.clientX - rect.left,
        y: ev.clientY - rect.top,
      };
    }

    canvas.addEventListener("pointerdown", function (ev) {
      if (ev.button !== 0 && ev.pointerType === "mouse") {
        return;
      }
      ev.preventDefault();
      if (typeof canvas.setPointerCapture === "function") {
        canvas.setPointerCapture(ev.pointerId);
      }
      var pt = getPoint(ev);
      drawing = true;
      lastX = pt.x;
      lastY = pt.y;
      configureStroke();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();

      if (!hasStroke) {
        hasStroke = true;
        placeholderEl.classList.add("is-hidden");
      }
    });

    canvas.addEventListener("pointermove", function (ev) {
      if (!drawing) {
        return;
      }
      ev.preventDefault();
      var pt = getPoint(ev);
      configureStroke();
      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      lastX = pt.x;
      lastY = pt.y;
    });

    function finishStroke() {
      if (!drawing) {
        return;
      }
      drawing = false;
      state.signatureDataUrl = canvas.toDataURL("image/png");
      onChange(true);
    }

    canvas.addEventListener("pointerup", finishStroke);
    canvas.addEventListener("pointercancel", finishStroke);

    window.requestAnimationFrame(function () {
      resizeCanvas();
      if (state.signatureDataUrl) {
        placeholderEl.classList.add("is-hidden");
        redrawFromDataUrl(state.signatureDataUrl);
      }
    });

    if (typeof window.ResizeObserver === "function") {
      activeResizeObserver = new window.ResizeObserver(resizeCanvas);
      activeResizeObserver.observe(canvas.parentElement || canvas);
    }

    return {
      clear: function () {
        var rect = canvas.getBoundingClientRect();
        ctx.clearRect(0, 0, rect.width, rect.height);
        hasStroke = false;
        state.signatureDataUrl = null;
        placeholderEl.classList.remove("is-hidden");
        onChange(false);
      },
    };
  }

  function renderSignScreen() {
    var win = el("main", "retro-window");
    var progress = createPixelProgress(2, 0, "다짐서 작성 1/2");
    win.appendChild(createTitleBar("다짐서 작성", progress, true));

    var body = el("div", "window-body");
    var grid = el("div", "sign-grid");

    // 왼쪽: 완성 요약
    var summary = el("section", "sign-summary");
    var schoolRow = el("div", "school-row");
    schoolRow.appendChild(createEmblemNode(true));
    var schoolBlock = el("div", "school-name-block");
    schoolBlock.appendChild(el("p", "school-name", CONTENT.school.name));
    schoolBlock.appendChild(el("p", "concept-sub", CONTENT.app.title));
    schoolRow.appendChild(schoolBlock);
    summary.appendChild(schoolRow);

    summary.appendChild(el("h2", "sign-heading", "약속 키링을 완성했어요!"));
    summary.appendChild(el("p", "sign-statement", CONTENT.certificate.pledgeStatement));

    var badgesWrap = el("div", "sign-badges-wrap");
    var badgesRow = el("div", "sign-badges-row");
    CONTENT.values.forEach(function (value) {
      badgesRow.appendChild(
        createBadgeNode(value, { unlocked: true, size: "sm", hideCredit: true })
      );
    });
    badgesWrap.appendChild(badgesRow);
    if (hasAnyAiBadge()) {
      badgesWrap.appendChild(
        createAiCredit(getBadgeCreditText(), "sign-badges-credit")
      );
    }
    summary.appendChild(badgesWrap);

    summary.appendChild(
      el("p", "sign-date", "오늘 날짜: " + formatDateKorean(new Date()))
    );
    grid.appendChild(summary);

    // 오른쪽: 이름 & 서명
    var form = el("section", "sign-form");

    var nameGroup = el("div", "field-group");
    var nameLabel = el("label", "field-label", "이름");
    nameLabel.setAttribute("for", "student-name-input");
    nameGroup.appendChild(nameLabel);

    var nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.id = "student-name-input";
    nameInput.className = "text-input";
    nameInput.maxLength = 20;
    nameInput.autocomplete = "off";
    nameInput.setAttribute("autocorrect", "off");
    nameInput.setAttribute("spellcheck", "false");
    nameInput.placeholder = "이름을 입력해 주세요";
    nameInput.value = state.studentName;
    nameGroup.appendChild(nameInput);
    form.appendChild(nameGroup);

    var sigGroup = el("div", "field-group field-group--grow");
    var sigLabelRow = el("div", "field-label-row");
    sigLabelRow.appendChild(el("span", "field-label", "서명"));
    var clearBtn = el("button", "btn btn-sm", "다시 쓰기");
    clearBtn.type = "button";
    sigLabelRow.appendChild(clearBtn);
    sigGroup.appendChild(sigLabelRow);

    var padWrap = el("div", "signature-pad-wrap");
    padWrap.appendChild(el("span", "signature-guide-line"));
    var padPlaceholder = el(
      "span",
      state.signatureDataUrl
        ? "signature-placeholder is-hidden"
        : "signature-placeholder",
      "여기에 손가락이나 마우스로 서명해 주세요"
    );
    padWrap.appendChild(padPlaceholder);

    var padCanvas = document.createElement("canvas");
    padCanvas.className = "signature-canvas";
    padCanvas.setAttribute("aria-label", "서명 그리기 영역");
    padWrap.appendChild(padCanvas);
    sigGroup.appendChild(padWrap);
    form.appendChild(sigGroup);

    form.appendChild(el("p", "privacy-note", CONTENT.app.privacyNotice));
    grid.appendChild(form);
    body.appendChild(grid);
    win.appendChild(body);

    // 하단 이동 바
    var footer = el("footer", "window-footer");
    var prevBtn = el("button", "btn", "이전");
    prevBtn.type = "button";
    prevBtn.addEventListener("click", goToSelectScreen);
    footer.appendChild(prevBtn);

    var hintEl = el("p", "footer-hint", "");
    footer.appendChild(hintEl);

    var submitBtn = el(
      "button",
      "btn btn-primary btn-primary--yellow",
      "다짐서 완성하기"
    );
    submitBtn.type = "button";
    footer.appendChild(submitBtn);

    function syncSubmitState() {
      var hasName = state.studentName.trim().length > 0;
      var hasSig = Boolean(state.signatureDataUrl);
      submitBtn.disabled = !(hasName && hasSig);
      if (!hasName && !hasSig) {
        hintEl.textContent = "이름과 서명을 모두 넣어 주세요.";
      } else if (!hasName) {
        hintEl.textContent = "이름을 입력해 주세요.";
      } else if (!hasSig) {
        hintEl.textContent = "서명을 그려 주세요.";
      } else {
        hintEl.textContent = "";
      }
    }

    nameInput.addEventListener("input", function () {
      state.studentName = nameInput.value;
      syncSubmitState();
    });

    var pad = setupSignaturePad(padCanvas, padPlaceholder, function () {
      syncSubmitState();
    });

    clearBtn.addEventListener("click", function () {
      pad.clear();
    });

    submitBtn.addEventListener("click", function () {
      if (state.studentName.trim().length === 0 || !state.signatureDataUrl) {
        return;
      }
      clearTimers();
      state.screen = "certificate";
      state.certStatus = "";
      state.certCleanFallback = false;
      render();
    });

    syncSubmitState();
    win.appendChild(footer);
    return win;
  }

  /* --------------------------------------------------------------------------
     화면 3-2: 가로형 스티커북 완성 상장 (1600×1131 캔버스 + PNG 내려받기)
     -------------------------------------------------------------------------- */
  function loadImageSafe(src) {
    return new Promise(function (resolve) {
      if (!hasText(src)) {
        resolve(null);
        return;
      }
      if (Object.prototype.hasOwnProperty.call(imageCache, src)) {
        resolve(imageCache[src]);
        return;
      }
      var img = new Image();
      if (/^https?:\/\//i.test(src)) {
        img.crossOrigin = "anonymous";
      }
      img.onload = function () {
        imageCache[src] = img;
        resolve(img);
      };
      img.onerror = function () {
        imageCache[src] = null;
        resolve(null);
      };
      img.src = src;
    });
  }

  function wrapKoreanText(ctx, text, maxWidth) {
    var safeText = String(text || "").trim();
    if (!safeText) {
      return [""];
    }
    var words = safeText.split(/\s+/);
    var lines = [];
    var current = "";

    words.forEach(function (word) {
      var candidate = current ? current + " " + word : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        return;
      }
      if (current) {
        lines.push(current);
        current = "";
      }
      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
        return;
      }
      // 긴 단어는 글자 단위로 줄바꿈
      var chunk = "";
      for (var i = 0; i < word.length; i += 1) {
        var ch = word[i];
        if (ctx.measureText(chunk + ch).width <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) {
            lines.push(chunk);
          }
          chunk = ch;
        }
      }
      current = chunk;
    });

    if (current) {
      lines.push(current);
    }
    return lines;
  }

  function drawContainedImage(ctx, img, x, y, w, h) {
    var scale = Math.min(w / img.width, h / img.height);
    var dw = img.width * scale;
    var dh = img.height * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function drawCertificateCheck(ctx, cx, cy, size) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.5, size * 0.22);
    ctx.lineCap = "square";
    ctx.lineJoin = "miter";
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.4, cy + size * 0.05);
    ctx.lineTo(cx - size * 0.1, cy + size * 0.35);
    ctx.lineTo(cx + size * 0.42, cy - size * 0.32);
    ctx.stroke();
    ctx.restore();
  }

  function drawCertificateCanvas(canvas, skipExternalImages) {
    var ctx = canvas.getContext("2d");
    if (!ctx) {
      return Promise.resolve();
    }

    var W = 1600;
    var H = 1131;
    canvas.width = W;
    canvas.height = H;

    var emblem = (CONTENT.school && CONTENT.school.emblem) || {};
    var loads = [
      skipExternalImages ? Promise.resolve(null) : loadImageSafe(emblem.src),
      loadImageSafe(state.signatureDataUrl),
    ];
    CONTENT.values.forEach(function (v) {
      var src = v.badge && v.badge.src;
      loads.push(skipExternalImages ? Promise.resolve(null) : loadImageSafe(src));
    });

    var fontsReady =
      document.fonts && document.fonts.ready
        ? document.fonts.ready.catch(function () {})
        : Promise.resolve();

    return Promise.all([fontsReady, Promise.all(loads)]).then(function (res) {
      var imgs = res[1];
      var emblemImg = imgs[0];
      var sigImg = imgs[1];
      var badgeImgs = imgs.slice(2);
      var today = new Date();
      var creditText = CONTENT.aiCreditText || "생성형 AI로 제작";

      // 1. 바깥 연하늘 모눈 바탕
      ctx.fillStyle = "#D6E4FA";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
      ctx.lineWidth = 2;
      for (var gx = 0; gx <= W; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (var gy = 0; gy <= H; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // 2. 메인 옛 컴퓨터 창
      var wx = 44;
      var wy = 36;
      var ww = 1512;
      var wh = 1059;

      ctx.fillStyle = INK;
      ctx.fillRect(wx + 12, wy + 12, ww, wh);
      ctx.fillStyle = "#F9EBD2";
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.strokeRect(wx, wy, ww, wh);

      // 3. 창 제목줄
      var tbH = 62;
      ctx.fillStyle = CONTENT.app.certificateAccent || "#7798E6";
      ctx.fillRect(wx, wy, ww, tbH);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.strokeRect(wx, wy, ww, tbH);

      ctx.fillStyle = INK;
      ctx.font = "700 25px " + FONT_DISPLAY;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(CONTENT.certificate.windowTitle, wx + 28, wy + tbH / 2 + 1);

      ctx.textAlign = "right";
      ctx.font = "700 23px " + FONT_DISPLAY;
      ctx.fillText(formatDateDots(today), wx + ww - 28, wy + tbH / 2 + 1);

      // 4. 상단 헤더 (교표 · 제목 · 배지 5개)
      var embX = 84;
      var embY = 128;
      var embSize = 108;
      ctx.fillStyle = INK;
      ctx.fillRect(embX + 4, embY + 4, embSize, embSize);
      ctx.fillStyle = emblemImg ? "#FFFFFF" : "#D8D8D8";
      ctx.fillRect(embX, embY, embSize, embSize);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.strokeRect(embX, embY, embSize, embSize);

      if (emblemImg) {
        drawContainedImage(ctx, emblemImg, embX + 8, embY + 8, embSize - 16, embSize - 16);
        if (emblem.isAiGenerated) {
          ctx.fillStyle = INK_GRAY;
          ctx.font = "400 12px " + FONT_BODY;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText(creditText, embX + embSize / 2, embY + embSize + 6);
        }
      } else {
        ctx.fillStyle = INK_GRAY;
        ctx.font = "700 24px " + FONT_DISPLAY;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(emblem.label || "교표", embX + embSize / 2, embY + embSize / 2);
      }

      // 학교명 + 다짐서 큰 제목
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = INK_MUTED;
      ctx.font = "700 23px " + FONT_DISPLAY;
      ctx.fillText(CONTENT.school.name, 218, 134);

      ctx.fillStyle = INK;
      ctx.font = "700 44px " + FONT_DISPLAY;
      var certTitle = CONTENT.certificate.title || CONTENT.app.title;
      var titleSize = 44;
      while (titleSize > 28 && ctx.measureText(certTitle).width > 670) {
        titleSize -= 2;
        ctx.font = "700 " + titleSize + "px " + FONT_DISPLAY;
      }
      ctx.fillText(certTitle, 218, 174);

      // 모은 키링 참 5개 + 위쪽 픽셀 비즈 고리 줄 (오른쪽 상단)
      var anyBadgeImg = badgeImgs.some(Boolean);
      var bW = anyBadgeImg ? 106 : 108;
      var bH = anyBadgeImg ? 104 : 76;
      var bGap = anyBadgeImg ? 14 : 14;
      var bTotalW = bW * CONTENT.values.length + bGap * (CONTENT.values.length - 1);
      var bStartX = 1516 - bTotalW;
      var bY = anyBadgeImg ? 128 : 148;
      var hasRenderedAiBadge = false;

      ctx.fillStyle = "#F0ECE4";
      ctx.fillRect(bStartX + 18, bY - 12, bTotalW - 36, 8);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.strokeRect(bStartX + 18, bY - 12, bTotalW - 36, 8);

      CONTENT.values.forEach(function (val, idx) {
        var bx = bStartX + idx * (bW + bGap);
        var bImg = badgeImgs[idx];
        var bLabel = (val.badge && val.badge.label) || val.name;

        // 작은 키링 고리 (하트·구름 등 위쪽이 들어간 모양에도 자연스럽게 연결되도록 여유 길이 확보)
        var claspH = bImg ? 30 : 13;
        ctx.fillStyle = "#F0ECE4";
        ctx.fillRect(bx + bW / 2 - 9, bY - 10, 18, claspH);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.strokeRect(bx + bW / 2 - 9, bY - 10, 18, claspH);

        if (bImg) {
          ctx.save();
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.shadowColor = "rgba(62, 39, 35, 0.34)";
          ctx.shadowOffsetX = 3;
          ctx.shadowOffsetY = 3;
          ctx.shadowBlur = 0;
          drawContainedImage(ctx, bImg, bx, bY, bW, bH);
          ctx.restore();
          if (val.badge && val.badge.isAiGenerated) {
            hasRenderedAiBadge = true;
          }

          // 체크 표시
          ctx.fillStyle = "#5DB96C";
          ctx.fillRect(bx + bW - 22, bY - 4, 24, 24);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3;
          ctx.strokeRect(bx + bW - 22, bY - 4, 24, 24);
          drawCertificateCheck(ctx, bx + bW - 10, bY + 8, 13);
        } else {
          var boxY = anyBadgeImg ? bY + Math.round((bH - 76) / 2) : bY;
          var boxH = anyBadgeImg ? 76 : bH;
          ctx.fillStyle = INK;
          ctx.fillRect(bx + 4, boxY + 4, bW, boxH);
          ctx.fillStyle = val.color;
          ctx.fillRect(bx, boxY, bW, boxH);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 4;
          ctx.strokeRect(bx, boxY, bW, boxH);

          ctx.fillStyle = "#D8D8D8";
          ctx.fillRect(bx + 8, boxY + 8, bW - 16, boxH - 16);
          ctx.lineWidth = 2.5;
          ctx.strokeRect(bx + 8, boxY + 8, bW - 16, boxH - 16);

          ctx.fillStyle = INK;
          ctx.font = "700 19px " + FONT_DISPLAY;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(bLabel, bx + bW / 2, boxY + boxH / 2 + 1);

          // 체크 표시
          ctx.fillStyle = "#5DB96C";
          ctx.fillRect(bx + bW - 18, boxY - 10, 26, 26);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3;
          ctx.strokeRect(bx + bW - 18, boxY - 10, 26, 26);
          drawCertificateCheck(ctx, bx + bW - 5, boxY + 3, 14);
        }
      });

      // 다짐서에서는 배지 줄 아래에 한 줄로 AI 제작 표시
      if (hasRenderedAiBadge) {
        ctx.fillStyle = INK_GRAY;
        ctx.font = "400 13px " + FONT_BODY;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(getBadgeCreditText(), bStartX + bTotalW / 2, bY + bH + 10);
      }

      // 5. 다짐 문구 바
      var stX = 84;
      var stY = 264;
      var stW = 1432;
      var stH = 64;
      ctx.fillStyle = "#FFF8EC";
      ctx.fillRect(stX, stY, stW, stH);
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.strokeRect(stX, stY, stW, stH);
      ctx.restore();

      var stmt = CONTENT.certificate.pledgeStatement || "";
      var stmtSize = 24;
      ctx.font = "600 " + stmtSize + "px " + FONT_BODY;
      while (stmtSize > 16 && ctx.measureText(stmt).width > stW - 48) {
        stmtSize -= 1;
        ctx.font = "600 " + stmtSize + "px " + FONT_BODY;
      }
      ctx.fillStyle = INK;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(stmt, stX + stW / 2, stY + stH / 2 + 1);

      // 6. 3×2 격자 (5개 핵심 가치 약속 15개 + 6번째 칸 날짜·이름·서명)
      var cols = 3;
      var gridX = 84;
      var gridY = 354;
      var cellW = 460;
      var cellH = 326;
      var colGap = 26;
      var rowGap = 24;
      var headH = 54;

      CONTENT.values.forEach(function (val, idx) {
        var col = idx % cols;
        var row = Math.floor(idx / cols);
        var cx = gridX + col * (cellW + colGap);
        var cy = gridY + row * (cellH + rowGap);

        // 그림자 + 카드
        ctx.fillStyle = INK;
        ctx.fillRect(cx + 6, cy + 6, cellW, cellH);
        ctx.fillStyle = "#FFF8EC";
        ctx.fillRect(cx, cy, cellW, cellH);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.strokeRect(cx, cy, cellW, cellH);

        // 가치 헤더
        ctx.fillStyle = val.color;
        ctx.fillRect(cx, cy, cellW, headH);
        ctx.strokeRect(cx, cy, cellW, headH);

        ctx.fillStyle = INK;
        ctx.font = "700 25px " + FONT_DISPLAY;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(val.order + ". " + val.name, cx + 20, cy + headH / 2 + 1);

        var pledges = Array.isArray(val.pledges) ? val.pledges.slice(0, 3) : [];
        ctx.textAlign = "right";
        ctx.font = "700 18px " + FONT_DISPLAY;
        ctx.fillText("약속 " + pledges.length + "개", cx + cellW - 18, cy + headH / 2 + 1);

        // 약속 3개 자동 줄바꿈 + 가용 높이에 맞춰 최대 글씨 크기 선택
        var padX = 22;
        var padY = 18;
        var availW = cellW - padX * 2 - 32;
        var availH = cellH - headH - padY * 2;

        var chosenSize = 15;
        var chosenBlocks = [];
        var chosenTotalH = 0;

        for (var fs = 24; fs >= 13; fs -= 1) {
          ctx.font = "400 " + fs + "px " + FONT_BODY;
          var lineH = Math.round(fs * 1.42);
          var itemGap = Math.round(fs * 0.65);
          var blocks = [];
          var totalH = 0;
          pledges.forEach(function (p, pIdx) {
            var lines = wrapKoreanText(ctx, (p && p.text) || "(약속 자리)", availW);
            blocks.push({ num: pIdx + 1, lines: lines });
            totalH += lines.length * lineH;
            if (pIdx < pledges.length - 1) {
              totalH += itemGap;
            }
          });
          if (totalH <= availH || fs === 13) {
            chosenSize = fs;
            chosenBlocks = blocks;
            chosenTotalH = totalH;
            break;
          }
        }

        var drawLineH = Math.round(chosenSize * 1.42);
        var drawGap = Math.round(chosenSize * 0.65);
        var curY = cy + headH + padY + Math.max(0, (availH - chosenTotalH) / 2);

        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        chosenBlocks.forEach(function (blk) {
          // 작은 체크 아이콘 박스
          var boxSize = Math.max(18, Math.min(22, chosenSize));
          var boxY = curY + Math.round((drawLineH - boxSize) / 2);
          ctx.fillStyle = "#5DB96C";
          ctx.fillRect(cx + padX, boxY, boxSize, boxSize);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.5;
          ctx.strokeRect(cx + padX, boxY, boxSize, boxSize);
          drawCertificateCheck(ctx, cx + padX + boxSize / 2, boxY + boxSize / 2, boxSize * 0.56);

          ctx.fillStyle = INK;
          ctx.font = "400 " + chosenSize + "px " + FONT_BODY;
          blk.lines.forEach(function (line) {
            ctx.fillText(line, cx + padX + boxSize + 10, curY);
            curY += drawLineH;
          });
          curY += drawGap;
        });
      });

      // 7. 6번째 칸: 날짜 · 이름 · 서명 · 완료 도장
      var sx = gridX + 2 * (cellW + colGap);
      var sy = gridY + 1 * (cellH + rowGap);

      ctx.fillStyle = INK;
      ctx.fillRect(sx + 6, sy + 6, cellW, cellH);
      ctx.fillStyle = "#FFF8EC";
      ctx.fillRect(sx, sy, cellW, cellH);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.strokeRect(sx, sy, cellW, cellH);

      ctx.fillStyle = "#62B8AD";
      ctx.fillRect(sx, sy, cellW, headH);
      ctx.strokeRect(sx, sy, cellW, headH);

      ctx.fillStyle = INK;
      ctx.font = "700 25px " + FONT_DISPLAY;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(CONTENT.certificate.signatureTitle || "약속 서명", sx + 20, sy + headH / 2 + 1);

      // 날짜
      ctx.textBaseline = "middle";
      ctx.fillStyle = INK_MUTED;
      ctx.font = "700 18px " + FONT_DISPLAY;
      ctx.fillText("날짜", sx + 24, sy + headH + 34);
      ctx.fillStyle = INK;
      ctx.font = "700 22px " + FONT_DISPLAY;
      ctx.fillText(formatDateKorean(today), sx + 90, sy + headH + 34);

      // 학교 · 이름
      ctx.fillStyle = INK_MUTED;
      ctx.font = "700 18px " + FONT_DISPLAY;
      ctx.fillText("이름", sx + 24, sy + headH + 74);
      var displayName = state.studentName.trim();
      var nameLine = CONTENT.school.name + "  " + displayName;
      var nameFont = 22;
      ctx.font = "700 " + nameFont + "px " + FONT_DISPLAY;
      while (nameFont > 15 && ctx.measureText(nameLine).width > cellW - 114) {
        nameFont -= 1;
        ctx.font = "700 " + nameFont + "px " + FONT_DISPLAY;
      }
      ctx.fillStyle = INK;
      ctx.fillText(nameLine, sx + 90, sy + headH + 74);

      // 서명 칸
      var boxX = sx + 22;
      var boxY = sy + headH + 104;
      var boxW = cellW - 44;
      var boxH = 146;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      ctx.save();
      ctx.strokeStyle = "rgba(62, 39, 35, 0.22)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(boxX + 18, boxY + boxH - 36);
      ctx.lineTo(boxX + boxW - 18, boxY + boxH - 36);
      ctx.stroke();
      ctx.restore();

      if (sigImg) {
        drawContainedImage(ctx, sigImg, boxX + 12, boxY + 8, boxW - 96, boxH - 16);
      }

      // 완료 도장
      ctx.save();
      ctx.translate(boxX + boxW - 48, boxY + boxH - 48);
      ctx.rotate(-0.14);
      ctx.strokeStyle = "rgba(212, 72, 64, 0.88)";
      ctx.fillStyle = "rgba(255, 240, 238, 0.78)";
      ctx.lineWidth = 4;
      ctx.fillRect(-34, -34, 68, 68);
      ctx.strokeRect(-34, -34, 68, 68);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-27, -27, 54, 54);
      ctx.fillStyle = "rgba(212, 72, 64, 0.94)";
      ctx.font = "700 18px " + FONT_DISPLAY;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CONTENT.certificate.stampLine1 || "약속", 0, -10);
      ctx.fillText(CONTENT.certificate.stampLine2 || "완료", 0, 12);
      ctx.restore();

      // 8. 하단 출처 한 줄
      ctx.fillStyle = INK_MUTED;
      ctx.font = "400 16px " + FONT_BODY;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CONTENT.app.sourceNotice, W / 2, wy + wh - 24);
    });
  }

  function downloadCertificatePng(canvas, statusEl) {
    var safeName = state.studentName
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, "_");
    var fileName =
      (CONTENT.certificate.downloadFilePrefix || "다짐서") +
      "_" +
      (safeName || "학생") +
      "_" +
      formatDateCompact(new Date()) +
      ".png";

    function triggerDownload(dataUrl, message) {
      var link = document.createElement("a");
      link.download = fileName;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      statusEl.textContent = message;
    }

    try {
      var url = canvas.toDataURL("image/png");
      triggerDownload(url, "다짐서 PNG 파일을 내려받았어요!");
    } catch (_err) {
      // file:// 로 직접 열었을 때 로컬 이미지 보안 제한이 걸리면 안전 fallback으로 재출력
      drawCertificateCanvas(canvas, true).then(function () {
        try {
          var fallbackUrl = canvas.toDataURL("image/png");
          triggerDownload(
            fallbackUrl,
            "이름·서명이 담긴 다짐서를 내려받았어요! (외부 그림까지 함께 저장하려면 깃헙 페이지스 주소에서 열어 주세요.)"
          );
        } catch (_err2) {
          statusEl.textContent =
            "이 브라우저에서는 로컬 파일 PNG 저장이 제한되어 있어요. 깃헙 페이지스 주소에서 열어 다시 시도해 주세요.";
        }
      });
    }
  }

  function renderCertificateScreen() {
    var win = el("main", "retro-window");
    var progress = createPixelProgress(2, 1, "다짐서 완성 2/2");
    win.appendChild(createTitleBar("다짐서 완성", progress, false));

    var body = el("div", "window-body window-body--cert");
    var stage = el("div", "cert-stage");

    var canvas = document.createElement("canvas");
    canvas.className = "cert-canvas";
    canvas.id = "certificate-canvas";
    canvas.width = 1600;
    canvas.height = 1131;
    canvas.setAttribute(
      "aria-label",
      CONTENT.school.name +
        " " +
        state.studentName.trim() +
        " 학생의 " +
        CONTENT.certificate.title +
        " (약속 15개와 키링 참 5개, 날짜, 서명 포함)"
    );
    stage.appendChild(canvas);

    // 스크린 리더용 약속 15개 텍스트 요약
    var srSummary = el("div", "sr-only");
    CONTENT.values.forEach(function (val) {
      var p = el(
        "p",
        "",
        val.name +
          ": " +
          val.pledges
            .map(function (item) {
              return item.text;
            })
            .join(", ")
      );
      srSummary.appendChild(p);
    });
    stage.appendChild(srSummary);

    body.appendChild(stage);
    win.appendChild(body);

    drawCertificateCanvas(canvas, state.certCleanFallback);

    var footer = el("footer", "window-footer");
    var editBtn = el("button", "btn", "이름·서명 고치기");
    editBtn.type = "button";
    editBtn.addEventListener("click", function () {
      clearTimers();
      state.screen = "sign";
      render();
    });
    footer.appendChild(editBtn);

    var statusEl = el("p", "footer-hint", state.certStatus);
    statusEl.setAttribute("role", "status");
    footer.appendChild(statusEl);

    var rightGroup = el("div", "footer-group");
    var downloadBtn = el(
      "button",
      "btn btn-primary btn-primary--yellow",
      "PNG로 내려받기"
    );
    downloadBtn.type = "button";
    downloadBtn.addEventListener("click", function () {
      downloadCertificatePng(canvas, statusEl);
    });
    rightGroup.appendChild(downloadBtn);

    var restartBtn = el("button", "btn", "처음으로");
    restartBtn.type = "button";
    restartBtn.addEventListener("click", resetAll);
    rightGroup.appendChild(restartBtn);

    footer.appendChild(rightGroup);
    win.appendChild(footer);
    return win;
  }

  function renderMissionHubScreen() {
    var win = el("main", "retro-window");
    win.appendChild(createTitleBar("미션 모아보기", null, false));

    var body = el("div", "window-body window-body--mission-hub");
    var head = el("div", "mission-hub-head");
    head.appendChild(el("h2", "mission-hub-title", "5대 핵심 가치 상황 미션"));
    head.appendChild(
      el(
        "p",
        "mission-hub-desc",
        "원하는 미션을 골라 바로 해 보세요. 여기서 해 본 미션은 학생 진행과 키링 참(배지)에 영향을 주지 않아요."
      )
    );
    body.appendChild(head);

    var grid = el("div", "mission-hub-grid");
    CONTENT.values.forEach(function (val, idx) {
      if (!isInteractiveMission(val)) {
        return;
      }
      var mission = val.mission;
      var tried = Boolean(state.previewHubDone[idx]);
      var card = el(
        "button",
        tried ? "mission-hub-card is-tried" : "mission-hub-card"
      );
      card.type = "button";
      card.setAttribute("data-mission-hub-id", val.id);
      card.style.setProperty("--hub-color", val.color);

      var bar = el("span", "mission-hub-bar");
      bar.setAttribute("aria-hidden", "true");
      card.appendChild(bar);

      var cardBody = el("span", "mission-hub-card-body");
      var topRow = el("span", "mission-hub-top");
      topRow.appendChild(
        el("span", "mission-hub-value", val.order + ". " + val.name)
      );
      topRow.appendChild(
        el("span", "mission-hub-status", tried ? "체험 완료" : "바로 하기")
      );
      cardBody.appendChild(topRow);

      var iconEl = el("span", "mission-hub-icon", mission.icon || "📌");
      iconEl.setAttribute("aria-hidden", "true");
      cardBody.appendChild(iconEl);

      cardBody.appendChild(el("span", "mission-hub-name", mission.title));
      if (hasText(mission.modeLabel)) {
        cardBody.appendChild(el("span", "mission-hub-mode", mission.modeLabel));
      }
      card.appendChild(cardBody);

      card.addEventListener("click", function () {
        openMissionPreview(idx);
      });
      grid.appendChild(card);
    });
    body.appendChild(grid);
    win.appendChild(body);

    var footer = el("footer", "window-footer window-footer--mission");
    var homeBtn = el("button", "btn", "처음으로");
    homeBtn.type = "button";
    homeBtn.id = "mission-hub-home-btn";
    homeBtn.addEventListener("click", returnToStartPreservingProgress);
    footer.appendChild(homeBtn);

    footer.appendChild(
      el("p", "footer-hint", "배지를 모으려면 첫 화면의 '약속 시작하기'로 들어가요.")
    );

    var spacer = el("span", "footer-spacer");
    spacer.setAttribute("aria-hidden", "true");
    footer.appendChild(spacer);
    win.appendChild(footer);
    return win;
  }

  function renderMissionPreviewScreen() {
    var idx = state.previewValueIndex;
    var value = CONTENT.values[idx];
    if (!value || !isInteractiveMission(value)) {
      return renderMissionHubScreen();
    }

    var win = el("main", "retro-window");
    win.appendChild(
      createTitleBar(
        "미션 모아보기 · " + value.order + ". " + value.name,
        null,
        false
      )
    );

    var body = el("div", "window-body window-body--mission");
    renderMissionBody(value, body, { isPreview: true, valueIndex: idx });
    win.appendChild(body);

    var footer = el(
      "footer",
      "window-footer window-footer--mission window-footer--mission-preview"
    );
    var backBtn = el("button", "btn", "미션 목록으로");
    backBtn.type = "button";
    backBtn.id = "mission-preview-back-btn";
    backBtn.addEventListener("click", openMissionHub);
    footer.appendChild(backBtn);

    var hintEl = el(
      "p",
      "footer-hint",
      "체험 화면이에요. 학생 진행과 키링 참(배지)에는 영향을 주지 않아요."
    );
    hintEl.id = "value-footer-hint";
    footer.appendChild(hintEl);

    var retryBtn = el("button", "btn", "다시 해 보기");
    retryBtn.type = "button";
    retryBtn.id = "mission-preview-retry-btn";
    retryBtn.addEventListener("click", function () {
      openMissionPreview(idx);
    });
    footer.appendChild(retryBtn);

    win.appendChild(footer);
    return win;
  }

  /* --------------------------------------------------------------------------
     전체 렌더링
     -------------------------------------------------------------------------- */
  function updateAccentColor() {
    var accent = CONTENT.app.defaultAccent || "#62B8AD";
    if (state.screen === "value") {
      accent = CONTENT.values[state.valueIndex].color || accent;
    } else if (
      state.screen === "missionPreview" &&
      CONTENT.values[state.previewValueIndex]
    ) {
      accent = CONTENT.values[state.previewValueIndex].color || accent;
    } else if (state.screen === "certificate") {
      accent = CONTENT.app.certificateAccent || "#7798E6";
    }
    document.documentElement.style.setProperty("--accent", accent);
  }

  function render() {
    updateAccentColor();

    var showDock =
      state.screen !== "start" &&
      state.screen !== "missionHub" &&
      state.screen !== "missionPreview";
    var shellClass = "app-shell";
    if (showDock) {
      shellClass += " app-shell--with-dock";
    }
    if (state.screen === "start") {
      shellClass += " app-shell--start";
    } else if (state.screen === "select") {
      shellClass += " app-shell--select";
    }
    appEl.className = shellClass;
    appEl.textContent = "";

    // select 화면은 scene-stage가 배경 그림을 직접 렌더링하므로 중복 방지
    if (state.screen !== "select") {
      var backdrop = createBackgroundBackdrop(
        state.screen === "start" ? "vivid" : "soft"
      );
      if (backdrop) {
        appEl.appendChild(backdrop);
      }
    }

    if (state.screen === "start") {
      var topSpacer = el("span", "start-top-spacer");
      topSpacer.setAttribute("aria-hidden", "true");
      appEl.appendChild(topSpacer);
      appEl.appendChild(renderStartScreen());

      var bg = CONTENT.background || {};
      if (hasText(bg.src) && bg.isAiGenerated) {
        appEl.appendChild(
          el("p", "bg-ai-credit", bg.creditText || "배경 그림: 생성형 AI로 제작")
        );
      } else {
        var bottomSpacer = el("span", "start-top-spacer");
        bottomSpacer.setAttribute("aria-hidden", "true");
        appEl.appendChild(bottomSpacer);
      }
      return;
    }

    if (state.screen === "select") {
      appEl.appendChild(renderSelectScreen());
    } else if (state.screen === "missionHub") {
      appEl.appendChild(renderMissionHubScreen());
    } else if (state.screen === "missionPreview") {
      appEl.appendChild(renderMissionPreviewScreen());
    } else if (state.screen === "value") {
      appEl.appendChild(renderValueScreen());
    } else if (state.screen === "sign") {
      appEl.appendChild(renderSignScreen());
    } else if (state.screen === "certificate") {
      appEl.appendChild(renderCertificateScreen());
    }

    if (showDock) {
      appEl.appendChild(createBadgeDock());
    }
  }

  render();
})();
