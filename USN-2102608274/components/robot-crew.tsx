"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

type CrewMember = { name: string; color: string; tool: "mic" | "wrench" | "lens" | "scanner" };
type RobotRig = { root: THREE.Group; head: THREE.Group; arms: THREE.Group[]; legs: THREE.Group[]; knees: THREE.Group[]; eyes: THREE.Mesh[]; happyEyes: THREE.Mesh[]; accent: THREE.MeshStandardMaterial; blinkAt: number; blinkUntil: number };
type HoloPanel = { root: THREE.Group; screen: THREE.MeshPhysicalMaterial; scan: THREE.Mesh; lines: THREE.Mesh[]; indicator: THREE.MeshStandardMaterial; frame: THREE.MeshPhysicalMaterial };
export type RobotInteraction = "idle" | "typing" | "listening" | "loading" | "success" | "warning" | "error";
type SceneControls = { update: (progress: number, workMode: boolean, interaction: RobotInteraction) => void; dispose: () => void };

const crew: CrewMember[] = [
  { name: "Echo", color: "#38d7c1", tool: "mic" },
  { name: "Forge", color: "#a7e96a", tool: "wrench" },
  { name: "Sage", color: "#b694ff", tool: "lens" },
  { name: "Guard", color: "#f3bd58", tool: "scanner" },
];

function rounded(w: number, h: number, d: number, radius: number, material: THREE.Material) {
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, radius), material);
}

function makeRobot(member: CrewMember, index: number) {
  const root = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({ color: "#f5f7f4", roughness: 0.22, metalness: 0.08, clearcoat: 0.9, clearcoatRoughness: 0.16 });
  const trim = new THREE.MeshPhysicalMaterial({ color: "#c9d0ce", roughness: 0.25, metalness: 0.78, clearcoat: 0.35 });
  const dark = new THREE.MeshPhysicalMaterial({ color: "#101820", roughness: 0.18, metalness: 0.32, clearcoat: 0.9 });
  const accent = new THREE.MeshStandardMaterial({ color: member.color, emissive: member.color, emissiveIntensity: 0.2, metalness: 0.32, roughness: 0.26 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: "#c8fff6" });
  const add = <T extends THREE.Object3D>(parent: THREE.Object3D, object: T, x = 0, y = 0, z = 0) => {
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  };
  const ball = (radius: number, material: THREE.Material) => new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 16), material);
  const cylinder = (top: number, bottom: number, height: number, material: THREE.Material, segments = 20) => new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, segments), material);

  add(root, cylinder(0.37, 0.4, 0.13, trim), 0, 1.51);
  const torso = add(root, rounded(0.94, 0.82, 0.61, 0.19, shell), 0, 1.08);
  add(torso, rounded(0.53, 0.3, 0.06, 0.065, trim), 0, 0.03, 0.34);
  add(torso, rounded(0.44, 0.2, 0.035, 0.04, dark), 0, 0.04, 0.385);
  add(torso, rounded(0.34, 0.025, 0.025, 0.012, accent), 0, -0.005, 0.41);
  add(torso, ball(0.035, trim), -0.39, 0.29, 0.315);
  add(torso, ball(0.035, trim), 0.39, 0.29, 0.315);

  const head = add(root, new THREE.Group(), 0, 2.02);
  add(head, rounded(1.02, 0.75, 0.69, 0.25, shell));
  add(head, rounded(0.88, 0.48, 0.11, 0.15, trim), 0, -0.015, 0.365);
  add(head, rounded(0.82, 0.42, 0.085, 0.13, dark), 0, -0.015, 0.416);
  const eyes = [-0.2, 0.2].map((x) => add(head, rounded(0.085, 0.17, 0.025, 0.04, eyeMat), x, 0, 0.467));
  const happyEyes = [-0.2, 0.2].map((x) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x - 0.075, -0.015, 0.47),
      new THREE.Vector3(x - 0.035, 0.035, 0.49),
      new THREE.Vector3(x + 0.035, 0.035, 0.49),
      new THREE.Vector3(x + 0.075, -0.015, 0.47),
    ]);
    const arc = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.022, 6, false), eyeMat.clone());
    arc.visible = false;
    head.add(arc);
    return arc;
  });
  add(head, cylinder(0.025, 0.025, 0.2, trim), index % 2 ? 0.26 : -0.26, 0.48, 0);
  add(head, ball(0.06, accent), index % 2 ? 0.26 : -0.26, 0.59, 0);
  [-1, 1].forEach((side) => {
    add(head, ball(0.14, trim), side * 0.52, -0.03, 0);
    add(head, rounded(0.07, 0.19, 0.07, 0.03, accent), side * 0.55, -0.03, 0.035);
  });

  const makeArm = (side: number) => {
    const arm = add(root, new THREE.Group(), side * 0.56, 1.36, 0);
    add(arm, ball(0.16, trim));
    add(arm, rounded(0.22, 0.42, 0.24, 0.09, shell), side * 0.045, -0.24, 0.01);
    add(arm, ball(0.105, trim), side * 0.07, -0.47, 0.025);
    add(arm, rounded(0.19, 0.29, 0.21, 0.07, shell), side * 0.1, -0.63, 0.04);
    const hand = add(arm, new THREE.Group(), side * 0.1, -0.82, 0.1);
    add(hand, ball(0.1, trim));
    add(hand, rounded(0.07, 0.16, 0.08, 0.03, shell), -0.055, -0.12, 0.015);
    add(hand, rounded(0.07, 0.16, 0.08, 0.03, shell), 0.055, -0.12, 0.015);
    return hand;
  };
  const leftHand = makeArm(-1);
  const rightHand = makeArm(1);

  const addTool = () => {
    if (member.tool === "mic") {
      add(rightHand, cylinder(0.095, 0.095, 0.1, accent, 24), 0, 0.1, 0.16);
      add(rightHand, rounded(0.12, 0.13, 0.1, 0.05, dark), 0, 0.22, 0.16);
      [-0.035, 0, 0.035].forEach((x, i) => add(rightHand, rounded(0.012, 0.035 + i % 2 * 0.025, 0.015, 0.006, eyeMat), x, 0.22, 0.22));
    } else if (member.tool === "wrench") {
      add(rightHand, cylinder(0.035, 0.035, 0.33, trim, 12), 0, 0.2, 0.16).rotation.z = -0.4;
      add(rightHand, ball(0.09, accent), 0.07, 0.35, 0.16);
      add(rightHand, ball(0.045, dark), 0.1, 0.35, 0.22);
    } else if (member.tool === "lens") {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 24), trim);
      add(rightHand, ring, 0, 0.24, 0.16);
      add(rightHand, cylinder(0.025, 0.025, 0.22, accent, 12), 0.12, 0.1, 0.16).rotation.z = -0.7;
    } else {
      add(rightHand, rounded(0.2, 0.24, 0.06, 0.035, dark), 0, 0.23, 0.17);
      add(rightHand, rounded(0.13, 0.17, 0.025, 0.025, accent), 0, 0.23, 0.215);
      add(rightHand, rounded(0.055, 0.055, 0.02, 0.02, eyeMat), 0, 0.23, 0.235);
    }
  };
  addTool();

  [-1, 1].forEach((side, legIndex) => {
    const leg = add(root, new THREE.Group(), side * 0.23, 0.65, 0);
    add(leg, ball(0.13, trim));
    add(leg, rounded(0.22, 0.32, 0.23, 0.07, shell), 0, -0.18, 0);
    const knee = add(leg, new THREE.Group(), 0, -0.38, 0);
    add(knee, ball(0.1, trim), 0, 0, 0.025);
    add(knee, rounded(0.22, 0.29, 0.23, 0.07, shell), 0, -0.16, 0);
    add(knee, ball(0.09, trim), 0, -0.31, 0.025);
    add(knee, rounded(0.32, 0.16, 0.48, 0.055, shell), 0, -0.38, 0.13 + legIndex * 0.025);
  });
  root.userData.name = member.name;
  const arms = root.children.filter((object): object is THREE.Group => object instanceof THREE.Group && object.position.y === 1.36);
  const legs = root.children.filter((object): object is THREE.Group => object instanceof THREE.Group && object.position.y === 0.65);
  const knees = legs.map((leg) => leg.children.find((object): object is THREE.Group => object instanceof THREE.Group)!).filter(Boolean);
  return { root, head, arms, legs, knees, eyes, happyEyes, accent, blinkAt: 2 + index * 0.83, blinkUntil: 0 } satisfies RobotRig;
}

function makeHoloPanel(accentColor: string, lineCount: number): HoloPanel {
  const root = new THREE.Group();
  const screen = new THREE.MeshPhysicalMaterial({ color: "#0b1714", emissive: accentColor, emissiveIntensity: 0.14, transparent: true, opacity: 0.91, roughness: 0.24, metalness: 0.18, clearcoat: 0.8, side: THREE.DoubleSide });
  const frame = new THREE.MeshPhysicalMaterial({ color: "#d7e5db", emissive: accentColor, emissiveIntensity: 0.7, roughness: 0.24, metalness: 0.55 });
  const indicator = new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 1.4 });
  const shell = rounded(0.98, 0.66, 0.055, 0.07, screen);
  shell.position.z = 0;
  root.add(shell);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.91, 0.018, 0.018), frame);
  edge.position.set(0, 0.3, 0.045);
  root.add(edge);
  const statusDot = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 10), indicator);
  statusDot.position.set(-0.39, 0.3, 0.055);
  root.add(statusDot);
  const lines: THREE.Mesh[] = [];
  for (let i = 0; i < lineCount; i += 1) {
    const width = i === 0 ? 0.45 : 0.29 + (i % 3) * 0.13;
    const line = new THREE.Mesh(new THREE.BoxGeometry(width, 0.025, 0.018), new THREE.MeshStandardMaterial({ color: i === 0 ? "#d4e5df" : accentColor, emissive: accentColor, emissiveIntensity: 0.58, transparent: true, opacity: i === 0 ? 0.96 : 0.72 }));
    line.position.set(-0.19 + width * 0.5, 0.16 - i * 0.105, 0.046);
    root.add(line);
    lines.push(line);
  }
  const scan = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.014, 0.012), new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.78 }));
  scan.position.set(0, 0.2, 0.06);
  root.add(scan);
  root.visible = false;
  return { root, screen, scan, lines, indicator, frame };
}

function createScene(canvasHost: HTMLDivElement, initialProgress: number, initialWorkMode: boolean, initialInteraction: RobotInteraction): SceneControls {
  const scene = new THREE.Scene();
  scene.background = null;
  const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 80);
  camera.position.set(0, 2.75, 9.4);
  camera.lookAt(0, 1.3, 0);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.className = "robot-canvas";
  canvasHost.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight("#ffffff", "#68756f", 2.1));
  const key = new THREE.DirectionalLight("#fffdf6", 3.2);
  key.position.set(-3, 7, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  scene.add(key);
  const rim = new THREE.DirectionalLight("#a6e8df", 1.3);
  rim.position.set(5, 4, -4);
  scene.add(rim);

  const deckMaterial = new THREE.MeshStandardMaterial({ color: "#27332e", roughness: 0.58, metalness: 0.5 });
  const sideMaterial = new THREE.MeshStandardMaterial({ color: "#8c9b95", roughness: 0.22, metalness: 0.82 });
  const conveyor = new THREE.Group();
  scene.add(conveyor);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.22, 2.12), deckMaterial);
  belt.position.set(0, 0.05, 0);
  belt.receiveShadow = true;
  conveyor.add(belt);
  [-1, 1].forEach((side) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.09, 0.09), sideMaterial);
    rail.position.set(0, 0.2, side * 1.07);
    rail.castShadow = true;
    conveyor.add(rail);
  });
  for (let i = 0; i < 16; i += 1) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.95, 16), sideMaterial);
    roller.rotation.x = Math.PI / 2;
    roller.position.set(-3.25 + i * 0.43, -0.08, 0);
    conveyor.add(roller);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ color: "#000000", opacity: 0.18 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.12;
  floor.receiveShadow = true;
  scene.add(floor);

  const robots = crew.map((member, index) => {
    const rig = makeRobot(member, index);
    rig.root.position.set((index - 1.5) * 1.52, 0.18, index === 1 || index === 2 ? 0 : -0.12);
    rig.root.scale.setScalar(index === 1 || index === 2 ? 0.96 : 0.88);
    rig.root.traverse((object) => { if (object instanceof THREE.Mesh) object.castShadow = true; });
    scene.add(rig.root);
    return rig;
  });
  const footShadows = robots.map((robot) => {
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.48, 24), new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.2, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(robot.root.position.x, -0.09, robot.root.position.z);
    shadow.scale.set(1.4, 0.7, 1);
    scene.add(shadow);
    return shadow;
  });
  const holoPanels = [makeHoloPanel("#38d7c1", 3), makeHoloPanel("#a7e96a", 4)];
  holoPanels.forEach((panel) => scene.add(panel.root));
  const voiceRings = [0, 1, 2].map((index) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32 + index * 0.1, 0.012, 8, 48), new THREE.MeshBasicMaterial({ color: "#55ead2", transparent: true, opacity: 0.72, depthWrite: false }));
    ring.visible = false;
    scene.add(ring);
    return ring;
  });
  const sparks = Array.from({ length: 7 }, (_, index) => {
    const material = new THREE.MeshStandardMaterial({ color: "#d5ff7b", emissive: "#b8ef67", emissiveIntensity: 2.3, transparent: true, opacity: 0.9 });
    const spark = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035 + (index % 2) * 0.012, 0), material);
    spark.visible = false;
    scene.add(spark);
    return spark;
  });

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clock = new THREE.Clock();
  let storyProgress = initialProgress;
  let workMode = initialWorkMode;
  let interaction = initialInteraction;
  let visible = true;
  let dockTween: gsap.core.Tween | null = null;
  const dock = { value: initialWorkMode ? 1 : 0 };
  const initialRoots = robots.map((robot) => robot.root.position.clone());
  const initialScales = robots.map((robot) => robot.root.scale.x);
  const targetVector = new THREE.Vector3();
  const rayVector = new THREE.Vector3();
  const cameraTarget = new THREE.Vector3(0, 1.25, 0);
  const targetFor = (screenX: number, screenY: number) => {
    camera.updateMatrixWorld();
    targetVector.set((screenX / window.innerWidth) * 2 - 1, 1 - (screenY / window.innerHeight) * 2, 0.5).unproject(camera);
    rayVector.copy(targetVector).sub(camera.position).normalize();
    const distance = -camera.position.z / rayVector.z;
    return camera.position.clone().addScaledVector(rayVector, distance);
  };
  const setCanvasMode = (active: boolean) => {
    const overlay = renderer.domElement.parentElement === document.body;
    if (active && !overlay) {
      document.body.appendChild(renderer.domElement);
      renderer.domElement.classList.add("robot-canvas-overlay");
      resize();
    } else if (!active && overlay) {
      canvasHost.appendChild(renderer.domElement);
      renderer.domElement.classList.remove("robot-canvas-overlay");
      resize();
    }
    visible = active || visible;
  };
  const interactionIndex: Record<RobotInteraction, number> = { idle: -1, typing: 0, listening: 0, loading: 1, success: 2, warning: 3, error: 3 };
  const animate = () => {
    const time = clock.getElapsedTime();
    if (workMode) {
      camera.position.set(0, 2.55, 12.8);
      cameraTarget.set(0, 1.38, 0);
      camera.lookAt(cameraTarget);
      const panel = document.querySelector<HTMLElement>(".workbench");
      const mobileStage = document.querySelector<HTMLElement>(".robot-mobile-dock");
      const box = (window.innerWidth <= 720 && mobileStage ? mobileStage : panel)?.getBoundingClientRect();
      if (box) {
        const compact = window.innerWidth <= 720;
        const xGap = compact ? Math.min(105, box.width * 0.27) : 78;
        const feetY = compact ? box.top + box.height * 0.83 : box.top + box.height * 0.58;
        [0, 1].forEach((index) => {
          const actor = robots[index];
          const side = index === 0 ? -1 : 1;
          const screenX = compact ? box.left + box.width * (index === 0 ? 0.25 : 0.75) : box.left + box.width / 2 + side * (box.width / 2 + xGap);
          const destination = targetFor(screenX, feetY);
          const settle = dock.value;
          actor.root.position.set(destination.x, destination.y + (1 - settle) * 0.055, destination.z);
          actor.root.scale.setScalar(compact ? 0.34 * settle : 0.46 * settle);
          actor.root.rotation.y = side * (interaction === "typing" && index === 0 ? 0.08 : 0.18);
          actor.root.visible = settle > 0.02;
        });
        [2, 3].forEach((index) => { robots[index].root.visible = false; });
        conveyor.visible = false;
        floor.visible = false;
        const echoActive = interaction === "typing" || interaction === "listening";
        const forgeActive = interaction === "loading" || interaction === "success" || interaction === "warning" || interaction === "error";
        const panelStates = [echoActive, forgeActive];
        holoPanels.forEach((holo, index) => {
          const actor = robots[index];
          const active = panelStates[index] && actor.root.visible;
          holo.root.visible = active;
          if (!active) return;
          const towardCenter = index === 0 ? 1 : -1;
          holo.root.position.set(
            actor.root.position.x + towardCenter * 0.7,
            actor.root.position.y + 1.48 + Math.sin(time * 1.6 + index) * 0.035,
            actor.root.position.z + 0.34,
          );
          holo.root.rotation.set(0, index === 0 ? 0.12 : -0.12, index === 0 ? -0.035 : 0.035);
          holo.root.scale.setScalar(compact ? 0.63 : 0.72);
          const alertColor = interaction === "error" ? "#ff7775" : "#f3bd58";
          const color = interaction === "error" || interaction === "warning" ? alertColor : index === 0 ? "#38d7c1" : "#a7e96a";
          holo.screen.emissive.set(color);
          holo.frame.emissive.set(color);
          holo.indicator.color.set(color);
          holo.indicator.emissive.set(color);
          holo.indicator.emissiveIntensity = 1.05 + Math.sin(time * 5) * 0.3;
          holo.scan.visible = interaction === "typing" || interaction === "listening" || interaction === "loading";
          (holo.scan.material as THREE.MeshBasicMaterial).color.set(color);
          holo.scan.position.y = -0.22 + ((time * (interaction === "loading" ? 1.1 : 0.65) + index * 0.3) % 1) * 0.43;
          holo.lines.forEach((line, lineIndex) => {
            const material = line.material as THREE.MeshStandardMaterial;
            material.emissive.set(color);
            line.scale.x = 0.88 + Math.sin(time * 1.8 + lineIndex * 0.9) * 0.08;
          });
        });
        voiceRings.forEach((ring, index) => {
          const listening = interaction === "listening" && robots[0].root.visible;
          ring.visible = listening;
          if (listening) {
            const pulse = (time * 0.7 + index / voiceRings.length) % 1;
            ring.position.set(robots[0].root.position.x, robots[0].root.position.y + 2.22, robots[0].root.position.z + 0.35);
            ring.scale.setScalar(0.68 + pulse * 0.72);
            (ring.material as THREE.MeshBasicMaterial).opacity = 0.62 * (1 - pulse);
          }
        });
        sparks.forEach((spark, index) => {
          const hammering = interaction === "loading" && robots[1].root.visible;
          spark.visible = hammering;
          if (hammering) {
            const phase = time * 6.4 + index * 1.73;
            spark.position.set(robots[1].root.position.x - 0.48 + Math.sin(phase) * 0.2, robots[1].root.position.y + 1.15 + ((phase * 0.08) % 0.38), robots[1].root.position.z + 0.48 + Math.cos(phase) * 0.1);
            const scale = 0.55 + (Math.sin(phase * 1.7) + 1) * 0.35;
            spark.scale.setScalar(scale);
            (spark.material as THREE.MeshStandardMaterial).opacity = 0.45 + (Math.sin(phase) + 1) * 0.25;
          }
        });
      }
    } else {
      conveyor.visible = true;
      floor.visible = true;
      holoPanels.forEach((panel) => { panel.root.visible = false; });
      voiceRings.forEach((ring) => { ring.visible = false; });
      sparks.forEach((spark) => { spark.visible = false; });
      let focusX = 0;
      let distance = 12.8;
      let angle = 0;
      let focusY = 1.23;
      if (storyProgress > 0.12 && storyProgress < 0.32) {
        const push = THREE.MathUtils.smoothstep(storyProgress, 0.12, 0.32);
        distance = THREE.MathUtils.lerp(12.8, 7.8, push);
        focusY = THREE.MathUtils.lerp(1.22, 1.42, push);
      } else if (storyProgress >= 0.32 && storyProgress < 0.84) {
        const orbit = THREE.MathUtils.clamp((storyProgress - 0.32) / 0.52, 0, 1);
        const step = Math.min(3, Math.floor(orbit * 4));
        const robotIndex = interactionIndex[interaction] >= 0 ? interactionIndex[interaction] : step;
        focusX = (robotIndex - 1.5) * 0.45;
        angle = THREE.MathUtils.lerp(-0.9, Math.PI * 1.1, orbit);
        distance = 7.6;
        focusY = 1.38;
      } else if (storyProgress >= 0.84) {
        const pull = THREE.MathUtils.smoothstep(storyProgress, 0.84, 1);
        distance = THREE.MathUtils.lerp(7.6, 12.8, pull);
        focusY = THREE.MathUtils.lerp(1.38, 1.12, pull);
      }
      const destination = new THREE.Vector3(focusX + Math.sin(angle) * distance, focusY + distance * 0.12, Math.cos(angle) * distance);
      camera.position.lerp(destination, calm ? 1 : 0.065);
      cameraTarget.x += (focusX - cameraTarget.x) * (calm ? 1 : 0.065);
      cameraTarget.y += (focusY - cameraTarget.y) * (calm ? 1 : 0.065);
      camera.lookAt(cameraTarget);
      robots.forEach((robot, index) => {
        robot.root.visible = true;
        robot.root.position.copy(initialRoots[index]);
        robot.root.scale.setScalar(initialScales[index]);
        robot.root.rotation.set(0, 0, 0);
      });
    }
    const timelineRobot = storyProgress >= 0.32 && storyProgress < 0.84 ? Math.min(3, Math.floor(((storyProgress - 0.32) / 0.52) * 4)) : -1;
    const activeRobot = workMode ? (interaction === "typing" || interaction === "listening" ? 0 : 1) : interactionIndex[interaction] >= 0 ? interactionIndex[interaction] : timelineRobot;
    robots.forEach((robot, index) => {
      const phase = time * 3.6 + index * 0.47;
      const active = index === activeRobot;
      if (!workMode) {
        robot.root.position.y = 0.18 + Math.max(0, Math.sin(phase * 2)) * 0.025;
        const stride = Math.sin(phase) * 0.42;
        robot.legs.forEach((leg, side) => { leg.rotation.x = side === 0 ? stride : -stride; });
        robot.knees.forEach((knee) => { knee.rotation.x = 0; });
        robot.arms.forEach((arm, side) => { arm.rotation.x = side === 0 ? -stride * 0.68 : stride * 0.68; });
      } else {
        robot.root.position.y += (Math.sin(time * 2.3 + index) * 0.014) * dock.value;
        robot.legs.forEach((leg) => { leg.rotation.x = 0; });
      }
      robot.head.rotation.y = active && interaction === "typing" ? Math.sin(time * 2.2) * 0.09 : 0;
      robot.head.rotation.z = active && interaction === "listening" ? 0.13 + Math.sin(time * 3.5) * 0.025 : active && interaction === "success" ? Math.sin(time * 2.6) * 0.045 : 0;
      robot.arms.forEach((arm) => { arm.rotation.set(0, 0, 0); });
      if (active && interaction === "listening") robot.arms[0].rotation.x = -0.9 + Math.sin(time * 4) * 0.09;
      if (active && interaction === "typing") robot.arms[1].rotation.x = -0.58 + Math.sin(time * 3.8) * 0.045;
      if (active && interaction === "loading") robot.arms[1].rotation.x = -0.9 + Math.sin(time * 9 + index) * 0.35;
      if (active && (interaction === "warning" || interaction === "error")) { robot.arms[0].rotation.z = 0.55; robot.arms[1].rotation.z = -0.55; }
      const alert = active && (interaction === "warning" || interaction === "error");
      const listening = active && interaction === "listening";
      robot.accent.emissiveIntensity = alert ? 0.7 : listening ? 0.25 + Math.max(0, Math.sin(time * 5)) * 0.45 : active && interaction === "success" ? 0.55 : 0.2;
      robot.accent.color.set(alert ? (interaction === "error" ? "#fa7676" : "#f3bd58") : crew[index].color);
      if (time > robot.blinkAt) { robot.blinkUntil = time + 0.13; robot.blinkAt = time + 3.5 + ((index * 17) % 5) * 0.23; }
      const blinking = time < robot.blinkUntil;
      const happy = active && interaction === "success";
      footShadows[index].position.x = robot.root.position.x;
      footShadows[index].position.z = robot.root.position.z;
      footShadows[index].visible = robot.root.visible;
      footShadows[index].scale.set(1.4 * robot.root.scale.x, 0.7 * robot.root.scale.x, 1);
      robot.eyes.forEach((eye) => { eye.visible = !happy; eye.scale.y = blinking ? 0.08 : 1; });
      robot.happyEyes.forEach((eye) => { eye.visible = happy; });
    });
    renderer.render(scene, camera);
  };
  const resize = () => {
    const overlay = renderer.domElement.parentElement === document.body;
    const width = Math.max(1, overlay ? window.innerWidth : canvasHost.clientWidth);
    const height = Math.max(1, overlay ? window.innerHeight : canvasHost.clientHeight);
    camera.aspect = width / height;
    camera.fov = overlay ? (width < 520 ? 34 : 31) : (width < 520 ? 37 : 31);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (calm) renderer.render(scene, camera);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvasHost);
  window.addEventListener("resize", resize);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = renderer.domElement.parentElement === document.body || entry.isIntersecting;
    if (!calm) renderer.setAnimationLoop(visible ? animate : null);
    else if (visible) animate();
  });
  visibilityObserver.observe(canvasHost);
  window.addEventListener("scroll", () => { if (workMode && visible) animate(); }, { passive: true });
  if (calm) animate(); else renderer.setAnimationLoop(animate);
  resize();
  setCanvasMode(workMode);

  return {
    update(progress, nextWorkMode, nextInteraction) {
      storyProgress = THREE.MathUtils.clamp(progress, 0, 1);
      interaction = nextInteraction;
      if (workMode !== nextWorkMode) {
        workMode = nextWorkMode;
        setCanvasMode(workMode);
        dockTween?.kill();
        if (calm) dock.value = workMode ? 1 : 0;
        else dockTween = gsap.to(dock, { value: workMode ? 1 : 0, duration: workMode ? 0.48 : 0.32, ease: workMode ? "back.out(1.35)" : "power2.inOut" });
      }
      if (calm && visible) animate();
    },
    dispose() {
      observer.disconnect();
      window.removeEventListener("resize", resize);
      visibilityObserver.disconnect();
      renderer.setAnimationLoop(null);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      dockTween?.kill();
      renderer.domElement.remove();
    },
  };
}

export default function RobotCrew({ progress = 0, workMode = false, interaction = "idle" }: { progress?: number; workMode?: boolean; interaction?: RobotInteraction }) {
  const host = useRef<HTMLDivElement>(null);
  const controls = useRef<SceneControls | null>(null);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    if (!host.current) return;
    try {
      controls.current = createScene(host.current, progress, workMode, interaction);
      return () => { controls.current?.dispose(); controls.current = null; };
    }
    catch { setAvailable(false); }
  }, []);

  useEffect(() => { controls.current?.update(progress, workMode, interaction); }, [progress, workMode, interaction]);

  return <div className="robot-crew-scene" ref={host} aria-hidden="true">
    {!available && <div className="robot-fallback">ShellSmith robot crew</div>}
  </div>;
}
