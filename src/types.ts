import type * as THREE from 'three/webgpu';
import type { Pose } from './body.ts';
import type { Dummy } from './dummy.ts';
import type { Frame } from './frame.ts';
import type { Bar, Ruling } from './judge.ts';
import type { Mover } from './body.ts';
import type { Robot } from './robot.ts';
import type { Lane } from './steel.ts';

/** one player's place: left (i = 0, s = -1, red) or right (i = 1, s = 1, blue) */
export interface Side {
  i: 0 | 1; s: -1 | 1;
  /** middle of the lane in metres, and metres per body height */
  x: number; tall: number;
  lane: Lane;
  /** the stand-in: plays when no person does. `move.to(pose)` makes it move. */
  dummy: Dummy; move: Mover;
  /** the person in front of the camera, if one plays here */
  person: Player | null;
  /** steel gate and the arm that holds it. While `rig` is 'gate' the game places both from z, y; 'free' leaves arm and gate to the mode. */
  gate: Frame; arm: Robot; rig: 'gate' | 'free'; z: number; y: number; lift: number; dim: boolean;
  pts: number; hits: number; clean: number;
  /** what this lane is dodging right now */
  zone: Zone;
  /** true while the dummy lies on the floor after a hit */
  out: boolean;
}

/** What must not be touched at zero. Bars are round sticks in body heights: x -0.6..0.6 from the lane's middle, y from the floor. */
export interface Zone { bars: Bar[]; /** things on the floor: judged over a slightly longer moment, because the body has to be in the air */ jump?: boolean }

/** A person as the game sees them. Everything in body heights, x to the right of the picture, y from the floor. */
export interface Player {
  readonly root: THREE.Object3D;
  /** the ruling for a moment on the clock of `performance.now()`; waits for the camera pictures of that moment */
  ruling(zone: Zone, at: number): Promise<Ruling>;
  /** 'left' | 'right' = the hand on that side of the picture is above the head */
  hand(): 'left' | 'right' | 'both' | null;
  upright(): boolean; present(): boolean;
  /** up on their feet at some time since then (clock of `performance.now()`) */
  tall(since: number): boolean;
  /** a part of the body is inside right now */
  touches(zone: Zone): boolean;
  /** draw the body as it was at the last ruling: photo with `photo`, else a flat colour. The canvas is 1.24 x 1.32 body heights, floor at the bottom. */
  draw(g: CanvasRenderingContext2D, k: number, photo: boolean, colour: string): void;
  /** the picture of this person stands still for a moment */
  hold(s: number): void;
  struck(): void; knocked(): void; up(): void;
  step(dt: number): void;
}

export interface Strike {
  zones: [Zone, Zone];
  /** 2 = counts double */
  worth?: number;
  /** seconds the picture stands still at zero; 0 for modes that keep running */
  freeze?: number;
  /** a bar may empty: knock-out possible */
  last?: boolean;
  /** called once the ruling is in, before points and calls */
  then?: (p: Side, r: Ruling, hit: boolean) => void;
}
export interface Outcome { hit: [boolean, boolean]; ko: boolean }

export type ModeId = 'steel' | 'cubes' | 'sabers';
export interface Mode {
  readonly id: ModeId;
  /** build meshes once and hide them; called behind the loading screen */
  init(): void;
  /** the mode takes over the hall / hands it back. After leave() nothing of the mode may be visible. */
  enter(): void; leave(): void;
  /** one round: 0 easy, 1 medium, 2 hard. Ends early when somebody is knocked out. */
  round(r: 0 | 1 | 2): Promise<Outcome | void>;
  /** one single hard strike, for sudden death */
  sudden(): Promise<Outcome>;
}
export type { Bar, Pose, Ruling };
