
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

const $ = (id) => document.getElementById(id);

const viewport = $("viewport");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111722);

const camera = new THREE.PerspectiveCamera(
  45,
  viewport.clientWidth / viewport.clientHeight,
  0.01,
  10000
);
camera.position.set(4, 3, 6);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(viewport.clientWidth, viewport.clientHeight);
renderer.shadowMap.enabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0x30384b, 2));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.5);
keyLight.position.set(5, 8, 5);
keyLight.castShadow = true;
scene.add(keyLight);

const grid = new THREE.GridHelper(20, 40, 0x46536b, 0x273246);
scene.add(grid);

let model = null;
let rigRoot = null;
let skeletonHelper = null;
let bones = [];
let selectedBone = null;
let mixer = null;
let previewAction = null;
let previewClock = new THREE.Clock();
let rigged = false;

function status(message) {
  $("status").textContent = message;
}

function frameObject(object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxSize = Math.max(size.x, size.y, size.z, 0.1);

  controls.target.copy(center);
  camera.position.set(
    center.x + maxSize * 1.4,
    center.y + maxSize * 0.8,
    center.z + maxSize * 1.8
  );
  camera.near = maxSize / 1000;
  camera.far = maxSize * 100;
  camera.updateProjectionMatrix();
  controls.update();
}

function clearRig() {
  if (skeletonHelper) {
    scene.remove(skeletonHelper);
    skeletonHelper = null;
  }
  if (rigRoot) {
    scene.remove(rigRoot);
    rigRoot = null;
  }
  bones = [];
  selectedBone = null;
  rigged = false;
  $("boneProps").hidden = true;
  $("boneEmpty").hidden = false;
}

function loadModel(file) {
  if (!file) return;

  const ext = file.name.split(".").pop().toLowerCase();
  const url = URL.createObjectURL(file);

  const done = (object) => {
    if (model) scene.remove(model);
    clearRig();

    model = object;
    model.name = file.name;
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    scene.add(model);
    frameObject(model);

    $("welcome").hidden = true;
    $("sceneTree").innerHTML =
      `<div class="tree-item selected">📦 ${file.name}</div>`;

    status(`Đã tải model: ${file.name}`);
    URL.revokeObjectURL(url);
  };

  const failed = (error) => {
    console.error(error);
    status("Không thể tải model. Hãy kiểm tra định dạng file.");
    URL.revokeObjectURL(url);
  };

  if (ext === "glb" || ext === "gltf") {
    new GLTFLoader().load(url, (gltf) => done(gltf.scene), undefined, failed);
  } else if (ext === "fbx") {
    new FBXLoader().load(url, done, undefined, failed);
  } else if (ext === "obj") {
    new OBJLoader().load(url, done, undefined, failed);
  } else {
    status("Định dạng chưa được hỗ trợ.");
    URL.revokeObjectURL(url);
  }
}

$("openModel").addEventListener("click", () => $("modelFile").click());

$("modelFile").addEventListener("change", (event) => {
  loadModel(event.target.files[0]);
});

function addBone(name, parent, position) {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.copy(position);

  if (parent) parent.add(bone);
  else rigRoot.add(bone);

  bones.push(bone);
  return bone;
}

function createRig(advanced = false) {
  if (!model) {
    status("Hãy nhập model trước.");
    return;
  }

  clearRig();

  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const height = Math.max(size.y, 0.1);
  const width = Math.max(size.x, height * 0.25);
  const depth = Math.max(size.z, height * 0.15);

  const bottom = box.min.y;
  const top = box.max.y;
  const midX = center.x;
  const midZ = center.z;

  rigRoot = new THREE.Group();
  rigRoot.name = "AutoRig";
  rigRoot.position.set(0, 0, 0);
  scene.add(rigRoot);

  const root = addBone(
    "Root",
    null,
    new THREE.Vector3(midX, bottom, midZ)
  );

  const hips = addBone(
    "Hips",
    root,
    new THREE.Vector3(0, height * 0.48, 0)
  );

  const spine = addBone(
    "Spine",
    hips,
    new THREE.Vector3(0, height * 0.12, 0)
  );

  const chest = addBone(
    "Chest",
    spine,
    new THREE.Vector3(0, height * 0.12, 0)
  );

  const neck = addBone(
    "Neck",
    chest,
    new THREE.Vector3(0, height * 0.12, 0)
  );

  addBone(
    "Head",
    neck,
    new THREE.Vector3(0, height * 0.1, 0)
  );

  for (const side of [-1, 1]) {
    const label = side < 0 ? "L" : "R";

    const shoulder = addBone(
      `Shoulder_${label}`,
      chest,
      new THREE.Vector3(side * width * 0.18, 0, 0)
    );

    const upperArm = addBone(
      `UpperArm_${label}`,
      shoulder,
      new THREE.Vector3(side * width * 0.18, 0, 0)
    );

    const forearm = addBone(
      `Forearm_${label}`,
      upperArm,
      new THREE.Vector3(side * width * 0.17, -height * 0.02, 0)
    );

    const hand = addBone(
      `Hand_${label}`,
      forearm,
      new THREE.Vector3(side * width * 0.12, 0, 0)
    );

    if (advanced) {
      for (let finger = 1; finger <= 5; finger++) {
        addBone(
          `Finger${finger}_${label}`,
          hand,
          new THREE.Vector3(
            side * width * 0.025,
            -height * 0.008,
            (finger - 3) * depth * 0.035
          )
        );
      }
    }

    const upperLeg = addBone(
      `UpperLeg_${label}`,
      hips,
      new THREE.Vector3(side * width * 0.09, -height * 0.08, 0)
    );

    const lowerLeg = addBone(
      `LowerLeg_${label}`,
      upperLeg,
      new THREE.Vector3(0, -height * 0.22, 0)
    );

    addBone(
      `Foot_${label}`,
      lowerLeg,
      new THREE.Vector3(0, -height * 0.18, depth * 0.04)
    );
  }

  // Căn chỉnh hệ xương theo vị trí model.
  rigRoot.position.set(0, 0, 0);
  rigRoot.updateMatrixWorld(true);

  // Hiển thị xương để người dùng kiểm tra.
  skeletonHelper = new THREE.SkeletonHelper(rigRoot);
  skeletonHelper.material.color.set(0x40d9ff);
  skeletonHelper.material.linewidth = 2;
  scene.add(skeletonHelper);

  $("showBones").checked = true;
  $("sceneTree").innerHTML =
    `<div class="tree-item">📦 ${model.name}</div>` +
    `<div class="tree-item selected">🦴 AutoRig (${bones.length} bones)</div>`;

  rigged = true;

  status(
    advanced
      ? `Đã tạo Film Rig với ${bones.length} xương.`
      : `Đã tạo Basic Rig với ${bones.length} xương.`
  );
}

$("autoRig").addEventListener("click", () => createRig(false));
$("advancedRig").addEventListener("click", () => createRig(true));

$("showBones").addEventListener("change", (event) => {
  if (skeletonHelper) skeletonHelper.visible = event.target.checked;
});

$("density").addEventListener("input", (event) => {
  $("densityOut").textContent = event.target.value;
});

function selectBone(bone) {
  selectedBone = bone;
  $("boneEmpty").hidden = true;
  $("boneProps").hidden = false;

  $("boneName").value = bone.name;

  const p = bone.position;
  const r = bone.rotation;

  $("boneX").value = p.x.toFixed(3);
  $("boneY").value = p.y.toFixed(3);
  $("boneZ").value = p.z.toFixed(3);

  $("rotX").value = THREE.MathUtils.radToDeg(r.x).toFixed(1);
  $("rotY").value = THREE.MathUtils.radToDeg(r.y).toFixed(1);
  $("rotZ").value = THREE.MathUtils.radToDeg(r.z).toFixed(1);
}

function nearestBone(point) {
  let best = null;
  let distance = Infinity;

  for (const bone of bones) {
    const worldPosition = new THREE.Vector3();
    bone.getWorldPosition(worldPosition);
    const d = worldPosition.distanceTo(point);

    if (d < distance) {
      distance = d;
      best = bone;
    }
  }

  return best;
}

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (!rigged || !skeletonHelper) return;

  const rect = renderer.domElement.getBoundingClientRect();
  const mouse = new THREE.Vector2(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(mouse, camera);

  const points = [];
  for (const bone of bones) {
    const p = new THREE.Vector3();
    bone.getWorldPosition(p);
    points.push({ bone, point: p });
  }

  const closest = points
    .map((item) => ({
      ...item,
      distance: raycaster.ray.distanceToPoint(item.point)
    }))
    .sort((a, b) => a.distance - b.distance)[0];

  if (closest && closest.distance < 0.3) {
    selectBone(closest.bone);
  }
});

$("applyBone").addEventListener("click", () => {
  if (!selectedBone) return;

  selectedBone.name = $("boneName").value || selectedBone.name;

  selectedBone.position.set(
    Number($("boneX").value) || 0,
    Number($("boneY").value) || 0,
    Number($("boneZ").value) || 0
  );

  selectedBone.rotation.set(
    THREE.MathUtils.degToRad(Number($("rotX").value) || 0),
    THREE.MathUtils.degToRad(Number($("rotY").value) || 0),
    THREE.MathUtils.degToRad(Number($("rotZ").value) || 0)
  );

  rigRoot.updateMatrixWorld(true);
  skeletonHelper.updateMatrixWorld(true);

  status(`Đã cập nhật xương ${selectedBone.name}.`);
});

$("editBones").addEventListener("click", () => {
  if (!rigged) {
    status("Hãy tạo rig trước.");
    return;
  }

  status("Chọn một xương trong vùng 3D để chỉnh sửa.");
});

document.querySelectorAll("[data-bone]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!rigged) {
      status("Hãy tạo rig trước.");
      return;
    }

    const type = button.dataset.bone;
    const parent = bones.find((bone) => bone.name === "Chest");

    if (!parent) return;

    const bone = addBone(
      `Extra_${type}_${bones.length}`,
      parent,
      new THREE.Vector3(0, 0.05, 0)
    );

    skeletonHelper.update();
    selectBone(bone);
    status(`Đã thêm xương ${bone.name}.`);
  });
});

function stopPreview() {
  if (previewAction) {
    previewAction.stop();
    previewAction = null;
  }
  mixer = null;
}

function playPreview() {
  if (!rigged) {
    status("Hãy tạo rig trước khi xem chuyển động.");
    return;
  }

  stopPreview();

  const motion = $("motion").value;
  const hips = bones.find((bone) => bone.name === "Hips");
  const spine = bones.find((bone) => bone.name === "Spine");
  const leftArm = bones.find((bone) => bone.name === "UpperArm_L");
  const rightArm = bones.find((bone) => bone.name === "UpperArm_R");

  if (!hips) return;

  previewClock.start();

  function animatePose() {
    if (!previewAction) return;

    const t = previewClock.getElapsedTime() * Number($("speed").value);

    hips.rotation.x = 0;
    hips.rotation.y = 0;
    hips.rotation.z = Math.sin(t * 2) * 0.04;

    if (spine) {
      spine.rotation.x = motion === "walk" ? Math.sin(t * 4) * 0.06 : 0;
    }

    if (motion === "walk") {
      if (leftArm) leftArm.rotation.z = Math.sin(t * 4) * 0.35;
      if (rightArm) rightArm.rotation.z = -Math.sin(t * 4) * 0.35;
    } else if (motion === "wave") {
      if (rightArm) rightArm.rotation.z = -1.1 + Math.sin(t * 4) * 0.25;
    } else {
      if (leftArm) leftArm.rotation.z = 0;
      if (rightArm) rightArm.rotation.z = 0;
    }

    requestAnimationFrame(animatePose);
  }

  previewAction = { stop: stopPreview };
  animatePose();
  status(`Đang xem thử: ${motion}`);
}

$("preview").addEventListener("click", playPreview);
$("stop").addEventListener("click", () => {
  stopPreview();
  for (const bone of bones) {
    bone.rotation.set(0, 0, 0);
  }
  status("Đã dừng chuyển động.");
});

$("export").addEventListener("click", () => {
  if (!model) {
    status("Không có model để xuất.");
    return;
  }

  const exporter = new GLTFExporter();

  exporter.parse(
    model,
    (result) => {
      const blob = new Blob([result], { type: "model/gltf-binary" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "rigged-model.glb";
      link.click();

      URL.revokeObjectURL(url);
      status("Đã xuất file GLB.");
    },
    (error) => {
      console.error(error);
      status("Xuất GLB thất bại.");
    },
    { binary: true, onlyVisible: true }
  );
});

window.addEventListener("resize", () => {
  const width = viewport.clientWidth;
  const height = viewport.clientHeight;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

animate();
