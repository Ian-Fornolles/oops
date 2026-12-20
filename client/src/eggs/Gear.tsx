import { useEffect, useRef, useState, type PointerEvent } from "react";
import brassUrl from "../assets/gear-brass.webp";
import copperUrl from "../assets/gear-copper.webp";
import { playCue } from "../sounds.ts";
import { between } from "./random.ts";

const GRAVITY = 2300; // pixels per second, per second
const BOUNCE = 0.52;
const ROLL = 105; // pixels per second, when nobody touches it
const FASTEST = 2600;
/** Seconds it lies still after being thrown, before it rolls on. */
const REST = 5;

/** Steampunk's passer-by: a loose gear that rolls across the floor. It can be picked up and thrown around. */
export function Gear({ onDone }: { onDone(): void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [size] = useState(() => between(92, 122));
  const [url] = useState(() => (Math.random() < 0.5 ? brassUrl : copperUrl));
  const held = useRef<{ dx: number; dy: number; trail: { x: number; y: number; at: number }[] } | null>(null);
  const body = useRef({ x: -size, y: 0, vx: ROLL, vy: 0, turn: 0, spin: 0, isLoose: false, rest: 0 });

  useEffect(() => {
    const radius = size * 0.48; // out to the teeth
    const gear = body.current;
    gear.y = innerHeight - radius;
    let last = performance.now();
    let lastClank = 0;
    let frame = 0;
    const clank = (speed: number, now: number) => {
      if (speed < 170 || now - lastClank < 90) return;
      lastClank = now;
      playCue("clank");
    };
    const move = (now: number) => {
      frame = requestAnimationFrame(move);
      let left = Math.min(0.05, (now - last) / 1000);
      last = now;
      const floor = innerHeight - radius;
      // In small steps, so that a fast throw cannot pass through the edge of the page.
      while (left > 0) {
        const seconds = Math.min(left, 1 / 120);
        left -= seconds;
        if (held.current) {
          gear.spin *= 0.96;
          gear.turn += gear.spin * seconds;
          continue;
        }
        gear.vy += GRAVITY * seconds;
        gear.x += gear.vx * seconds;
        gear.y += gear.vy * seconds;
        if (gear.y > floor) {
          gear.y = floor;
          clank(gear.vy, now);
          gear.vy = gear.vy > 90 ? -gear.vy * BOUNCE : 0;
        }
        if (gear.y < radius) {
          gear.y = radius;
          clank(-gear.vy, now);
          gear.vy = Math.abs(gear.vy) * BOUNCE;
        }
        // Thrown, it stays on the page. Rolling by itself, it comes and goes through the sides.
        if (gear.isLoose && (gear.x < radius || gear.x > innerWidth - radius)) {
          const isLeft = gear.x < radius;
          gear.x = isLeft ? radius : innerWidth - radius;
          clank(Math.abs(gear.vx), now);
          gear.vx = Math.abs(gear.vx) * BOUNCE * (isLeft ? 1 : -1);
        }
        if (gear.y >= floor - 0.5) {
          // On the floor its teeth grip: it turns as fast as it rolls, and slows down.
          gear.spin += (gear.vx / radius - gear.spin) * Math.min(1, seconds * 14);
          if (gear.isLoose) gear.vx *= Math.exp(-seconds * 0.9);
        }
        gear.turn += gear.spin * seconds;
        if (gear.isLoose) {
          gear.rest = Math.abs(gear.vx) < 14 && gear.vy === 0 ? gear.rest + seconds : 0;
          if (gear.rest > REST) gear.isLoose = false;
        } else if (gear.y >= floor - 0.5) gear.vx += (ROLL - gear.vx) * Math.min(1, seconds * 1.5);
      }
      const { style } = button.current!;
      style.translate = `${gear.x - size / 2}px ${gear.y - size / 2}px`;
      style.setProperty("--turn", `${gear.turn}rad`);
      if (!gear.isLoose && gear.x > innerWidth + size) onDone();
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, [size, onDone]);

  const grab = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault(); // the code keeps the keyboard
    event.currentTarget.setPointerCapture(event.pointerId);
    const gear = body.current;
    Object.assign(gear, { vx: 0, vy: 0, isLoose: true, rest: 0 });
    held.current = { dx: gear.x - event.clientX, dy: gear.y - event.clientY, trail: [{ x: event.clientX, y: event.clientY, at: event.timeStamp }] };
    playCue("press");
  };
  const drag = (event: PointerEvent) => {
    if (!held.current) return;
    const { dx, dy, trail } = held.current;
    const gear = body.current;
    const half = size / 2;
    const x = Math.min(innerWidth - half, Math.max(half, event.clientX + dx));
    gear.spin += ((x - gear.x) / half) * 2;
    gear.x = x;
    gear.y = Math.min(innerHeight - half, Math.max(half, event.clientY + dy));
    trail.push({ x: event.clientX, y: event.clientY, at: event.timeStamp });
    while (trail.length > 2 && event.timeStamp - trail[0].at > 90) trail.shift();
  };
  const toss = (event: PointerEvent) => {
    if (!held.current) return;
    // It leaves the hand as fast as the hand moved just before.
    const { trail } = held.current;
    held.current = null;
    const seconds = Math.max(0.016, (event.timeStamp - trail[0].at) / 1000);
    const limit = (speed: number) => Math.max(-FASTEST, Math.min(FASTEST, speed));
    const gear = body.current;
    gear.vx = limit((event.clientX - trail[0].x) / seconds);
    gear.vy = limit((event.clientY - trail[0].y) / seconds);
    gear.spin = gear.vx / (size / 2);
  };

  return (
    <div className="egg" aria-hidden="true">
      <button ref={button} type="button" tabIndex={-1} className="loose-gear" style={{ width: size, height: size, translate: "-300px 0" }} onPointerDown={grab} onPointerMove={drag} onPointerUp={toss} onPointerCancel={toss}>
        <img src={url} alt="" draggable={false} />
      </button>
    </div>
  );
}
