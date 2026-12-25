import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Mic } from "lucide-react";
import { RobotCanvas } from "./components/RobotCanvas";
import { CornerBrackets } from "./components/CornerBrackets";
import { ChamferWord, GradientWord } from "./components/GradientBoxHeadline";
import { LiveTranslateDrawer } from "./components/LiveTranslateDrawer";
import {
  ACHIEVEMENTS,
  CERTIFICATIONS,
  EDUCATION,
  INTRO_FOCUS_ROWS,
  INTRO_PROMPTS,
  PROFILE,
  PROJECTS,
  RESUME_URL,
  SKILL_GROUPS,
} from "./data/resume";

const SECTION_META = [
  { id: "intro", label: "INTRO", railPct: 0 },
  { id: "skills", label: "SKILLS", railPct: 31 },
  { id: "projects", label: "PROJECTS", railPct: 62 },
] as const;

export default function App() {
  const [activeSection, setActiveSection] = useState(0);
  const [translatorOpen, setTranslatorOpen] = useState(false);

  // Auto-typing prompt loop for Intro
  const [typedText, setTypedText] = useState("");
  const [promptIdx, setPromptIdx] = useState(0);

  // Skills carousel
  const [activeSkillIdx, setActiveSkillIdx] = useState(0);
  const [skillsPaused, setSkillsPaused] = useState(false);

  // Projects showcase
  const [activeProjectIdx, setActiveProjectIdx] = useState(0);
  const [swapping, setSwapping] = useState(false);
  const swapTimerRef = useRef<number | null>(null);

  // Prompt typing effect (38ms type, 2.6s hold, 2 chars/14ms delete, 250ms wait)
  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setTypedText(INTRO_PROMPTS[0]);
      return;
    }

    let timeoutId = 0;
    let idx = 0;
    let charLen = 0;
    let deleting = false;

    const step = () => {
      const current = INTRO_PROMPTS[idx];
      if (!deleting) {
        charLen += 1;
        setTypedText(current.slice(0, charLen));
        if (charLen >= current.length) {
          deleting = true;
          timeoutId = window.setTimeout(step, 2600);
        } else {
          timeoutId = window.setTimeout(step, 38);
        }
      } else {
        charLen = Math.max(0, charLen - 2);
        setTypedText(current.slice(0, charLen));
        if (charLen === 0) {
          deleting = false;
          idx = (idx + 1) % INTRO_PROMPTS.length;
          setPromptIdx(idx);
          timeoutId = window.setTimeout(step, 250);
        } else {
          timeoutId = window.setTimeout(step, 14);
        }
      }
    };

    timeoutId = window.setTimeout(step, 380);
    return () => window.clearTimeout(timeoutId);
  }, []);

  // Track active section for right rail & reveal observer
  useEffect(() => {
    const sections = SECTION_META.map((s) => document.getElementById(s.id)).filter(
      Boolean
    ) as HTMLElement[];

    const railObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.45) {
            const idx = SECTION_META.findIndex((s) => s.id === entry.target.id);
            if (idx >= 0) setActiveSection(idx);
          }
        });
      },
      { threshold: [0.45, 0.65] }
    );
    sections.forEach((el) => railObserver.observe(el));

    const revealEls = Array.from(document.querySelectorAll(".rv"));
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => revealObserver.observe(el));

    return () => {
      railObserver.disconnect();
      revealObserver.disconnect();
    };
  }, []);

  // Auto-advance skills tab carousel every 2.8s when not hovered
  useEffect(() => {
    if (skillsPaused) return;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveSkillIdx((prev) => (prev + 1) % SKILL_GROUPS.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [skillsPaused]);

  useEffect(() => {
    return () => {
      if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
    };
  }, []);

  const changeProject = (nextIndex: number) => {
    const wrapped = (nextIndex + PROJECTS.length) % PROJECTS.length;
    if (wrapped === activeProjectIdx || swapping) return;
    setSwapping(true);
    if (swapTimerRef.current) window.clearTimeout(swapTimerRef.current);
    swapTimerRef.current = window.setTimeout(() => {
      setActiveProjectIdx(wrapped);
      setSwapping(false);
    }, 280);
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const nextPrompt = INTRO_PROMPTS[(promptIdx + 1) % INTRO_PROMPTS.length];
  const currentSkill = SKILL_GROUPS[activeSkillIdx];
  const currentProject = PROJECTS[activeProjectIdx];
  const nextProject = PROJECTS[(activeProjectIdx + 1) % PROJECTS.length];

  // Ordered skill carousel track so active tab slides cleanly into focus
  const visibleSkillTabs = useMemo(() => {
    return [0, 1, 2, 3].map((offset) => {
      const idx = (activeSkillIdx + offset) % SKILL_GROUPS.length;
      return { idx, group: SKILL_GROUPS[idx], offset };
    });
  }, [activeSkillIdx]);

  return (
    <div className="relative min-h-screen bg-[#efece6] text-[#141414] overflow-x-clip">
      {/* Fixed 3D Ceramic Robot Canvas */}
      <RobotCanvas />

      {/* Fixed vertical architectural guides (17%, 50%, 83%) */}
      <div aria-hidden="true" className="grid-guide-line hidden md:block" style={{ left: "17%" }} />
      <div aria-hidden="true" className="grid-guide-line" style={{ left: "50%" }} />
      <div aria-hidden="true" className="grid-guide-line hidden md:block" style={{ left: "83%" }} />

      {/* Fixed Header Navigation (52px tall, three-zone contract, no backdrop blur over WebGL) */}
      <header className="fixed top-0 left-0 right-0 z-30 h-[52px] bg-[#efece6]/95 border-b border-[#141414]/12">
        <div className="h-full grid grid-cols-[1fr_auto] md:grid-cols-[17%_1fr_17%] items-center">
          {/* Brand Zone */}
          <a
            href="#intro"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("intro");
            }}
            className="h-full px-4 md:px-5 inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 md:border-r md:border-[#141414]/10"
          >
            <svg
              aria-hidden="true"
              width="24"
              height="24"
              viewBox="0 0 28 28"
              fill="none"
              className="shrink-0"
            >
              <defs>
                <linearGradient id="brandMarkGrad" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffb347" />
                  <stop offset="45%" stopColor="#ff5a5f" />
                  <stop offset="100%" stopColor="#ff3d8b" />
                </linearGradient>
              </defs>
              <path
                d="M23.5 9.2V7A3.5 3.5 0 0 0 20 3.5H7A3.5 3.5 0 0 0 3.5 7v14A3.5 3.5 0 0 0 7 24.5h13a3.5 3.5 0 0 0 3.5-3.5v-2.2"
                stroke="url(#brandMarkGrad)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="11.2" cy="14" r="1.75" fill="#141414" />
              <circle cx="17.2" cy="13.4" r="1.75" fill="#141414" />
            </svg>
            <span className="text-[15px] md:text-[16px] font-medium tracking-[-0.02em] uppercase">
              {PROFILE.fullName}
            </span>
          </a>

          {/* Navigation Zone (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex h-full items-center justify-center gap-8 px-6 font-mono-label text-[11px] text-[#141414]/75"
          >
            <a
              href="#intro"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("intro");
              }}
              className={`hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 0 ? "text-[#141414] underline underline-offset-4" : ""
              }`}
            >
              Intro
            </a>
            <a
              href="#skills"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("skills");
              }}
              className={`hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 1 ? "text-[#141414] underline underline-offset-4" : ""
              }`}
            >
              Skills
            </a>
            <a
              href="#projects"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("projects");
              }}
              className={`hover:text-[#141414] transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 2 ? "text-[#141414] underline underline-offset-4" : ""
              }`}
            >
              Projects
            </a>
            <a
              href={RESUME_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#141414] transition-colors whitespace-nowrap shrink-0"
            >
              Resume
              <ArrowUpRight className="w-3 h-3" />
            </a>
          </nav>

          {/* Primary Action Zone */}
          <div className="h-full px-3 md:px-4 flex items-center justify-end md:border-l md:border-[#141414]/10">
            <button
              type="button"
              onClick={() => setTranslatorOpen(true)}
              className="launch-btn h-[30px] px-3 inline-flex items-center gap-1.5 font-mono-label text-[10px] md:text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-3 h-3" />
              Live Translate
            </button>
          </div>
        </div>
      </header>

      {/* Fixed Right Section Rail (hidden on mobile) */}
      <aside
        aria-label="Section indicator"
        className="hidden lg:flex fixed right-6 top-1/2 -translate-y-1/2 z-20 h-[270px] flex-col items-end justify-between"
      >
        <div className="relative h-[220px] flex items-center">
          {/* 14 vertical tiny dots */}
          <div className="flex flex-col justify-between h-full py-1 pr-0.5" aria-hidden="true">
            {Array.from({ length: 14 }).map((_, i) => (
              <span
                key={i}
                className={`block w-[3px] h-[3px] rounded-full transition-colors ${
                  Math.round((activeSection / 2) * 13) === i
                    ? "bg-[#141414]"
                    : "bg-[#141414]/25"
                }`}
              />
            ))}
          </div>

          {/* Floating active label */}
          <button
            type="button"
            onClick={() =>
              scrollToSection(SECTION_META[(activeSection + 1) % SECTION_META.length].id)
            }
            className="absolute right-4 px-2 py-1 bg-[#efece6]/92 border border-[#141414]/15 font-mono-label text-[10px] text-[#141414] whitespace-nowrap transition-transform duration-700 cursor-pointer"
            style={{
              top: 0,
              transform: `translateY(${SECTION_META[activeSection].railPct * 2.2}px)`,
              transitionTimingFunction: "cubic-bezier(0.2, 0.7, 0.2, 1)",
            }}
          >
            {SECTION_META[activeSection].label}
          </button>
        </div>

        <a
          href={RESUME_URL}
          target="_blank"
          rel="noreferrer"
          className="font-mono-label text-[10px] text-[#141414]/65 hover:text-[#141414] transition-colors whitespace-nowrap"
        >
          PDF ↗
        </a>
      </aside>

      {/* Main Content Layer */}
      <main className="relative z-10">
        {/* ================= SECTION 1: INTRO ================= */}
        <section
          id="intro"
          className="relative min-h-screen w-full pt-[52px] flex flex-col justify-between"
        >
          {/* Prompt Box + Horizontal Rule + Focus List */}
          <div className="relative w-full mt-[10vh] md:mt-[16vh]">
            {/* Horizontal hairline rule spanning from prompt box to 83% guide */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute h-px bg-[#141414]/15"
              style={{ left: "calc(17% + 24.4%)", right: "17%", top: "42px" }}
            />

            {/* Prompt Box */}
            <div className="px-4 md:px-0 md:ml-[17%] md:w-[24.4%] max-w-md md:max-w-none rv in">
              <div className="w-[40px] h-[40px] border border-[#141414]/35 border-b-0 bg-[#efece6]/88 flex items-center justify-center font-serif text-2xl leading-none select-none">
                “
              </div>
              <div className="relative corner-brackets border border-[#141414]/35 bg-[#efece6]/88 px-3.5 py-3 min-h-[76px]">
                <CornerBrackets />
                <p className="font-mono-label text-[11px] leading-[1.48] text-[#141414]">
                  {typedText}
                  <span aria-hidden="true" className="block-caret" />
                </p>
              </div>
              <p className="mt-2.5 font-mono-label text-[10px] leading-[1.45] text-[#141414]/38 line-clamp-2">
                {nextPrompt}
              </p>
            </div>

            {/* Right-aligned core focus rows aligned to 83% guide */}
            <div className="hidden md:block absolute right-[17%] top-[43px] w-[23%] rv rv-d2 in">
              <ul className="divide-y divide-[#141414]/12 border-b border-[#141414]/12">
                {INTRO_FOCUS_ROWS.map((row, i) => (
                  <li
                    key={row}
                    className={`h-[26px] flex items-center font-mono-label text-[10px] ${
                      i === INTRO_FOCUS_ROWS.length - 1
                        ? "text-[#141414]/50"
                        : "text-[#141414]/88"
                    }`}
                  >
                    <span className="pl-[18%] truncate">{row}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bottom Anchor Row: Name Display Boxes + Subline + Scroll Arrow */}
          <div className="relative w-full pb-8 md:pb-10 pt-24">
            {/* Hairline rule at bottom 14% from 50% to right edge */}
            <div
              aria-hidden="true"
              className="hidden md:block absolute h-px bg-[#141414]/14 right-0"
              style={{ left: "50%", bottom: "110px" }}
            />

            <div className="px-4 md:px-0 md:ml-[17%] flex flex-col gap-3">
              <p className="font-mono-label text-[11px] md:text-[12px] text-[#141414]/80 mobile-paper-back w-fit rv rv-d1 in">
                {PROFILE.degree} · SJBIT
              </p>

              <h1
                className="flex flex-col items-start gap-2 font-normal tracking-[-0.03em] text-[#141414] rv rv-d2 in"
                style={{ fontSize: "clamp(42px, 5.25vw, 90px)" }}
              >
                <ChamferWord
                  text={PROFILE.firstName}
                  gradientId="heroNameGrad"
                  className="mobile-paper-back"
                />
                <GradientWord
                  text={PROFILE.lastInitial}
                  className="mobile-paper-back"
                />
              </h1>
            </div>

            {/* Subline placed clear of the pedestal on desktop */}
            <div className="px-4 mt-5 md:mt-0 md:px-0 md:absolute md:left-[calc(62%+18px)] md:bottom-9 max-w-[260px] rv rv-d3 in">
              <p className="text-[14px] leading-[1.45] text-[#141414]/80 mobile-paper-back">
                {PROFILE.scoreSummary}. {PROFILE.location}.
              </p>
            </div>

            {/* Scroll Cue Bottom Right */}
            <button
              type="button"
              onClick={() => scrollToSection("skills")}
              className="hidden md:inline-flex flex-col items-center gap-2 absolute right-7 bottom-8 cursor-pointer group"
              aria-label="Scroll to skills section"
            >
              <span className="font-mono-label text-[10px] text-[#141414]/65 group-hover:text-[#141414] transition-colors">
                Scroll
              </span>
              <span className="relative corner-brackets w-8 h-8 inline-flex items-center justify-center border border-[#141414]/20 bg-[#efece6]/85">
                <CornerBrackets />
                <ArrowDown className="w-3.5 h-3.5 scroll-bob" />
              </span>
            </button>
          </div>
        </section>

        {/* ================= SECTION 2: SKILLS & EDUCATION ================= */}
        <section
          id="skills"
          className="relative min-h-screen w-full pt-24 pb-20 flex flex-col justify-between"
        >
          {/* Tab Carousel Strip starting at 17% guide */}
          <div
            className="w-full overflow-hidden border-y border-[#141414]/12 bg-[#efece6]/88"
            onMouseEnter={() => setSkillsPaused(true)}
            onMouseLeave={() => setSkillsPaused(false)}
          >
            <div className="flex items-stretch md:ml-[17%] overflow-x-auto no-scrollbar">
              {visibleSkillTabs.map(({ idx, group, offset }) => {
                const isActive = offset === 0;
                return (
                  <button
                    key={`${group.id}-${offset}`}
                    type="button"
                    onClick={() => {
                      setSkillsPaused(true);
                      setActiveSkillIdx(idx);
                    }}
                    className={`relative shrink-0 w-[260px] md:w-[31vw] h-[74px] flex items-center text-left transition-opacity duration-500 cursor-pointer border-r border-[#141414]/10 ${
                      isActive
                        ? "opacity-100 bg-[#efece6]"
                        : "opacity-30 hover:opacity-70"
                    }`}
                  >
                    <span
                      className={`w-[60px] h-full shrink-0 flex items-center justify-center font-mono-label text-[11px] tabular-nums border-r border-[#141414]/10 ${
                        isActive ? "text-[#141414]" : "text-[#141414]/55"
                      }`}
                    >
                      {group.index}
                    </span>
                    <span className="px-5 text-[15px] md:text-[17px] font-medium tracking-[-0.015em] truncate">
                      {group.shortLabel}
                    </span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-[2px]"
                        style={{
                          background:
                            "linear-gradient(90deg, #ff8a3d 0%, #ff5a5f 55%, #ff3d8b 100%)",
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Skills detail & Education on left band so robot close-up remains prominent */}
          <div className="px-4 md:px-0 md:ml-[17%] md:w-[40%] mt-12 md:mt-16 flex flex-col gap-10">
            {/* Active Skill Group */}
            <div className="bg-[#efece6]/90 border border-[#141414]/16 p-5 md:p-6 corner-brackets rv">
              <CornerBrackets />
              <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-[#141414]/12">
                <span className="font-mono-label text-[10px] text-[#141414]/55 tabular-nums">
                  {currentSkill.index} · Technical Skills
                </span>
                <span className="font-mono-label text-[10px] text-[#141414]/45 tabular-nums">
                  {activeSkillIdx + 1} / {SKILL_GROUPS.length}
                </span>
              </div>
              <h2 className="mt-4 text-[22px] md:text-[26px] font-medium tracking-[-0.02em] leading-tight">
                {currentSkill.category}
              </h2>
              <p className="mt-3 text-[15px] leading-[1.65] text-[#141414]/82">
                {currentSkill.items.join("  ·  ")}
              </p>

              {/* Quick category switcher */}
              <div className="mt-5 pt-4 border-t border-[#141414]/10 flex flex-wrap gap-x-4 gap-y-2">
                {SKILL_GROUPS.map((g, idx) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setSkillsPaused(true);
                      setActiveSkillIdx(idx);
                    }}
                    className={`font-mono-label text-[10px] tabular-nums transition-colors cursor-pointer ${
                      idx === activeSkillIdx
                        ? "text-[#141414] underline underline-offset-4"
                        : "text-[#141414]/45 hover:text-[#141414]"
                    }`}
                  >
                    {g.index}
                  </button>
                ))}
              </div>
            </div>

            {/* Education List */}
            <div className="bg-[#efece6]/90 border-t border-[#141414]/20 pt-5 rv rv-d1">
              <p className="font-mono-label text-[11px] text-[#141414]/55 mb-4">
                Education
              </p>
              <div className="divide-y divide-[#141414]/12 border-b border-[#141414]/12">
                {EDUCATION.map((edu) => (
                  <div key={edu.institution} className="py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-[15px] font-medium text-[#141414]">
                        {edu.institution}
                      </h3>
                      <span className="font-mono-label text-[10px] text-[#141414]/55 tabular-nums">
                        {edu.period}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13.5px] text-[#141414]/75">
                      {edu.degree} · {edu.location}
                    </p>
                    <p className="mt-1 font-mono-label text-[10px] text-[#141414]/65 tabular-nums">
                      {edu.score}
                    </p>
                    {edu.coursework && (
                      <p className="mt-1.5 text-[12px] leading-[1.5] text-[#141414]/55">
                        Coursework: {edu.coursework}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Section 2 Headline Bottom Left */}
          <div className="px-4 md:px-0 md:ml-[17%] mt-14 rv rv-d2">
            <span className="font-mono-label text-[12px] text-[#141414]/60 block mb-2">
              ··
            </span>
            <div
              className="flex flex-col items-start gap-2 font-normal tracking-[-0.03em] leading-[1.02]"
              style={{ fontSize: "clamp(28px, 3vw, 52px)" }}
            >
              <span className="px-3.5 py-1 border border-[#141414] rounded-md bg-[#efece6]/88">
                Technical Skills
              </span>
              <span className="mobile-paper-back">&amp; Education</span>
            </div>
          </div>
        </section>

        {/* ================= SECTION 3: PROJECTS, ACHIEVEMENTS & CERTS ================= */}
        <section id="projects" className="relative min-h-screen w-full pt-24 pb-16">
          {/* 60px Project Header Strip */}
          <div className="h-[60px] border-y border-[#141414]/14 bg-[#efece6]/90 px-4 md:px-0 flex items-center justify-between">
            <div className="flex items-center gap-4 md:ml-[17%] min-w-0">
              <span className="font-mono-label text-[11px] text-[#141414]/55 shrink-0">
                PRJCT
              </span>
              <span className="relative corner-brackets px-2 py-0.5 border border-[#141414]/25 font-mono-label text-[11px] tabular-nums shrink-0">
                <CornerBrackets />
                {currentProject.index}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#141414] shrink-0" aria-hidden="true" />
              <span className="text-[15px] md:text-[17px] font-medium truncate">
                {currentProject.title}
              </span>
            </div>

            <div className="hidden sm:flex items-center gap-4 pr-4 md:pr-[17%]">
              <a
                href={currentProject.githubUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono-label text-[11px] text-[#141414]/65 hover:text-[#141414] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                GitHub
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Main Project Showcase + Next Ghost Preview */}
          <div className="relative mt-14 md:mt-20 px-4 md:px-0">
            <div className="md:ml-[17%] md:w-[36%] max-w-xl bg-[#efece6]/92 md:bg-[#efece6]/88 p-5 md:p-6 border border-[#141414]/12">
              <div className={swapping ? "swap-out" : "swap-in"}>
                <p className="font-mono-label text-[11px] text-[#141414]/55 mb-2">
                  {currentProject.tagline}
                </p>
                <h2
                  className="font-normal tracking-[-0.025em] leading-[1.12] text-[#141414]"
                  style={{ fontSize: "clamp(26px, 2.75vw, 44px)" }}
                >
                  {currentProject.title}
                </h2>
                <ul className="mt-5 space-y-3 text-[15px] leading-[1.6] text-[#141414]/82">
                  {currentProject.highlights.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
                <div className="mt-6 flex items-center gap-3">
                  <span aria-hidden="true" className="w-8 h-px bg-[#141414]" />
                  <a
                    href={currentProject.githubUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono-label text-[11px] text-[#141414] hover:underline underline-offset-4 inline-flex items-center gap-1"
                  >
                    View on GitHub
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* Project Controls */}
              <div className="mt-8 pt-4 border-t border-[#141414]/12 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => changeProject(activeProjectIdx - 1)}
                    aria-label="Previous project"
                    className="w-10 h-10 inline-flex items-center justify-center border border-[#141414]/22 hover:bg-[#141414] hover:text-[#efece6] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => changeProject(activeProjectIdx + 1)}
                    aria-label="Next project"
                    className="w-10 h-10 inline-flex items-center justify-center border border-[#141414]/22 hover:bg-[#141414] hover:text-[#efece6] transition-colors cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  {PROJECTS.map((proj, idx) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => changeProject(idx)}
                      className={`font-mono-label text-[11px] tabular-nums transition-colors cursor-pointer ${
                        idx === activeProjectIdx
                          ? "text-[#141414] underline underline-offset-4"
                          : "text-[#141414]/40 hover:text-[#141414]"
                      }`}
                    >
                      {proj.index}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Faint next-project preview on right of 83% guide */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-6 right-0 w-[16%] pl-4 text-[#141414]/15 pointer-events-none select-none overflow-hidden"
            >
              <p className="font-mono-label text-[10px] mb-1">{nextProject.index}</p>
              <p className="text-[22px] leading-tight tracking-[-0.02em]">
                {nextProject.title}
              </p>
            </div>
          </div>

          {/* All 4 Projects Index Strip */}
          <div className="mt-16 border-t border-[#141414]/14 bg-[#efece6]/95">
            <div className="px-4 md:px-0 md:ml-[17%] md:mr-[17%] py-14 grid grid-cols-1 lg:grid-cols-2 gap-12">
              {/* Achievements */}
              <div className="rv">
                <p className="font-mono-label text-[11px] text-[#141414]/55 pb-3 border-b border-[#141414]/15">
                  Achievements
                </p>
                <ul className="divide-y divide-[#141414]/12 border-b border-[#141414]/12">
                  {ACHIEVEMENTS.map((item) => (
                    <li key={item.title} className="py-4">
                      <h3 className="text-[15.5px] font-medium text-[#141414]">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-[14px] leading-[1.55] text-[#141414]/72">
                        {item.detail}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Certifications + Contact */}
              <div className="flex flex-col justify-between gap-10 rv rv-d1">
                <div>
                  <p className="font-mono-label text-[11px] text-[#141414]/55 pb-3 border-b border-[#141414]/15">
                    Certifications
                  </p>
                  <ul className="divide-y divide-[#141414]/12 border-b border-[#141414]/12">
                    {CERTIFICATIONS.map((cert) => (
                      <li
                        key={cert.title}
                        className="py-4 flex flex-wrap items-baseline justify-between gap-2"
                      >
                        <span className="text-[15px] font-medium text-[#141414]">
                          {cert.title}
                        </span>
                        <span className="font-mono-label text-[10px] text-[#141414]/55">
                          {cert.issuer}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border border-[#141414]/16 p-5 bg-[#f7f5f0]">
                  <p className="font-mono-label text-[10px] text-[#141414]/55 mb-2">
                    Contact &amp; Links
                  </p>
                  <div className="flex flex-col gap-1.5 text-[14px]">
                    <a
                      href={`mailto:${PROFILE.email}`}
                      className="hover:underline underline-offset-4"
                    >
                      {PROFILE.email}
                    </a>
                    <span className="tabular-nums text-[#141414]/75">
                      {PROFILE.phone}
                    </span>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#141414]/12 flex flex-wrap items-center gap-5 font-mono-label text-[11px]">
                    <a
                      href={PROFILE.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                    >
                      LinkedIn
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                    <a
                      href={PROFILE.github}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                    >
                      GitHub
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                    <a
                      href={RESUME_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                    >
                      Resume PDF
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Compact Editorial Footer */}
      <footer className="relative z-10 border-t border-[#141414]/14 bg-[#efece6] py-16 px-4 text-center">
        <p className="font-mono-label text-[11px] text-[#141414]/65 tracking-[0.06em]">
          {PROFILE.fullName} · {PROFILE.phone} · {PROFILE.email}
        </p>
      </footer>

      {/* Real-time Gemini Live Speech-to-Speech Translation Drawer */}
      <LiveTranslateDrawer
        open={translatorOpen}
        onClose={() => setTranslatorOpen(false)}
      />
    </div>
  );
}
