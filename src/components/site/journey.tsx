"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Glass } from "./glass";
import type { Motion } from "./motion";
import { CUTS, STORY_END, type StoryGL } from "./story-gl";

/** `width` = how far the big word stretches while it is on screen. Order matches CLIPS after the hero. */
const STEPS = [
  { word: "Washed", width: 104, text: "Cotton gets a wash. Silk, wool and suits get dry cleaned. Tell us about a stain and it is treated first." },
  { word: "Dried", width: 122, text: "Aired on a line, so it does not come back stiff or stretched." },
  { word: "Steamed", width: 92, text: "Steam loosens the creases before the iron goes near them." },
  { word: "Pressed", width: 96, text: "Collar, placket, sleeves, then the back. Ironed by hand." },
  { word: "Folded", width: 114, text: "Packed and brought home. You get a link on WhatsApp to see where your order is." },
] as const;

const DYES = [
  { name: "Rani pink", hex: "#c2185f" },
  { name: "Marigold", hex: "#e58a12" },
  { name: "Indigo", hex: "#27408f" },
  { name: "Bottle green", hex: "#17674a" },
  { name: "White", hex: "#ecebe6" },
] as const;

/** From when to when a step has the screen to itself, in story units. */
const span = (i: number) => [CUTS[i][1] - 0.15, i + 1 < CUTS.length ? CUTS[i + 1][0] : STORY_END] as const;

/** Clothes on a sunny line; the scroll closes them into the machine door and follows one shirt until it is folded. */
export function Journey({ orderHref, motion }: { orderHref: string; motion: Motion }) {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const storyRef = useRef<StoryGL | null>(null);
  const [dye, setDye] = useState<string>(DYES[0].hex);
  const dyeRef = useRef<string>(DYES[0].hex);

  useEffect(() => {
    const root = rootRef.current, canvas = canvasRef.current, video = videoRef.current;
    if (!root || !canvas || !video) return;
    gsap.registerPlugin(ScrollTrigger);
    const still = motion === "still";

    video.muted = true; // React leaves this out of the server HTML, and autoplay needs it
    if (still) video.pause();
    else void video.play().catch(() => {});

    let dead = false;
    let visible = true;
    const s = { t: 0 };
    const push = () => {
      storyRef.current?.setTime(s.t);
      storyRef.current?.setRunning(visible && !still && !document.hidden);
    };

    import("./story-gl")
      .then((m) => {
        if (dead) return;
        storyRef.current = m.createStoryGL(canvas, video, motion);
        storyRef.current.setTint(dyeRef.current);
        push();
        // the canvas takes over from the plain video once it has something to show
        const show = () => canvas.setAttribute("data-on", "");
        if (video.readyState >= 2) show();
        else {
          video.addEventListener("loadeddata", show, { once: true });
          window.setTimeout(show, 2500);
        }
      })
      .catch(() => {}); // no WebGL: the hero video stays and the captions still tell the story

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: still ? true : 0.6,
        },
        onUpdate: push,
      });
      tl.to(s, { t: STORY_END, duration: STORY_END }, 0);
      tl.to(".ws-hero-copy", { yPercent: -18, autoAlpha: 0, duration: 0.45 }, 0.1);
      STEPS.forEach((step, i) => {
        const [a, b] = span(i);
        tl.fromTo(`.ws-cap-${i}`, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 }, a);
        // words arrive squeezed and get pulled flat, like cloth
        tl.fromTo(`.ws-cap-${i} h2`, { "--wd": 50 }, { "--wd": step.width, duration: 0.6, ease: "power2.out" }, a);
        tl.fromTo(`.ws-cap-${i} p`, { y: 34, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3 }, a + 0.15);
        tl.fromTo(`.ws-dot-${i}`, { "--on": 0 }, { "--on": 1, duration: 0.2 }, a);
        if (i < STEPS.length - 1) {
          tl.to(`.ws-cap-${i}`, { autoAlpha: 0, y: -50, duration: 0.28 }, b);
          tl.to(`.ws-dot-${i}`, { "--on": 0, duration: 0.2 }, b);
        }
      });
      tl.fromTo([".ws-steps", ".ws-dye"], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, span(0)[0]);
      ScrollTrigger.create({
        trigger: root,
        start: "top bottom",
        end: "bottom top",
        onToggle: (t) => {
          visible = t.isActive;
          push();
        },
      });
    }, root);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && motion === "full") storyRef.current?.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    };
    const onResize = () => storyRef.current?.resize();
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", push);
    return () => {
      dead = true;
      canvas.removeAttribute("data-on");
      ctx.revert();
      storyRef.current?.dispose();
      storyRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", push);
    };
  }, [motion]);

  const jump = (i: number) => {
    const root = rootRef.current;
    if (!root) return;
    const [a, b] = span(i);
    const top = root.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + ((a + (b - a) * 0.7) / STORY_END) * (root.offsetHeight - window.innerHeight), behavior: "smooth" });
  };

  return (
    <section ref={rootRef} className="ws-journey" aria-label="How your clothes are looked after">
      <div className="ws-j-stage">
        <video ref={videoRef} poster="/site/story/hero.jpg" muted loop playsInline preload="auto" disablePictureInPicture aria-hidden="true">
          <source src="/site/story/hero.mp4" type="video/mp4" />
        </video>
        <canvas ref={canvasRef} className="ws-canvas" aria-hidden="true" />

        <div className="ws-hero-copy">
          <h1>Laundry day is off your list.</h1>
          <p>We pick up, wash, dry clean, press and bring it back. You just wear it.</p>
          <div className="ws-row">
            <Link className="ws-btn ws-btn-gold ws-btn-lg" href={orderHref}>Order a pickup</Link>
            <a className="ws-btn ws-btn-clear ws-btn-lg" href="#rates">See prices</a>
          </div>
        </div>

        <ol className="ws-caps">
          {STEPS.map((s, i) => (
            <li key={s.word} className={`ws-cap ws-cap-${i}`}>
              <h2>{s.word}</h2>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="ws-steps">
          {STEPS.map((s, i) => (
            <button key={s.word} type="button" className={`ws-dot-${i}`} onClick={() => jump(i)}><span>{s.word}</span></button>
          ))}
        </div>
        <div className="ws-dye">
          <Glass radius={28}>
            <fieldset>
              <legend>Colour the clothes</legend>
              {DYES.map((d) => (
                <label key={d.hex} title={d.name}>
                  <input
                    type="radio" name="ws-dye" value={d.hex} checked={dye === d.hex} aria-label={d.name}
                    style={{ "--c": d.hex } as React.CSSProperties}
                    onChange={() => { setDye(d.hex); dyeRef.current = d.hex; storyRef.current?.setTint(d.hex); }}
                  />
                </label>
              ))}
            </fieldset>
          </Glass>
        </div>
      </div>
    </section>
  );
}
