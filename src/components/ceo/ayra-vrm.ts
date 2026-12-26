/**
 * AYRA as a VRM 1.0 model. It draws the same AvatarFrame her portrait does. The 3D libraries are
 * downloaded only when a model address is set.
 */
import type { AvatarFrame } from "@/lib/ceo/avatar/frame";
import {
  missingParts,
  toVrm,
  VRM_BONES,
  VRM_EXPRESSIONS,
  type VrmBone,
} from "@/lib/ceo/avatar/vrm-map";

export type AyraVrm = {
  draw: (frame: AvatarFrame, seconds: number) => void;
  dispose: () => void;
};

/** Loads the model onto the canvas; null when it can't be shown, so her portrait stays. */
export async function createAyraVrm(
  canvas: HTMLCanvasElement,
  url: string,
  lost: () => void,
): Promise<AyraVrm | null> {
  try {
    const [THREE, { GLTFLoader }, { VRMLoaderPlugin, VRMUtils }] = await Promise.all([
      import("three"),
      import("three/examples/jsm/loaders/GLTFLoader.js"),
      import("@pixiv/three-vrm"),
    ]);
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = await loader.loadAsync(url);
    const vrm = gltf.userData["vrm"] as import("@pixiv/three-vrm").VRM | undefined;
    if (!vrm || vrm.meta.metaVersion !== "1") {
      console.warn("AYRA: the model is not VRM 1.0, so her portrait stays.");
      renderer.dispose();
      return null;
    }
    const bone = (name: VrmBone) => vrm.humanoid.getNormalizedBoneNode(name);
    const bones = [...VRM_BONES.needed, ...VRM_BONES.optional];
    const missing = missingParts({
      bones: bones.filter((b) => bone(b)),
      expressions: VRM_EXPRESSIONS.filter((e) => vrm.expressionManager?.getExpression(e)),
    });
    if (missing.bones.length || missing.expressions.length)
      console.warn("AYRA: the model lacks", missing);

    const scene = new THREE.Scene();
    scene.add(vrm.scene);
    scene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.5, 1.5, 2);
    scene.add(sun);
    // Head and shoulders, framed like her portrait.
    vrm.scene.updateMatrixWorld(true);
    const head = vrm.humanoid.getRawBoneNode("head")?.getWorldPosition(new THREE.Vector3());
    const eyeLevel = (head?.y ?? 1.4) + 0.03;
    const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
    camera.position.set(0, eyeLevel, 1.6);
    camera.lookAt(0, eyeLevel - 0.04, 0);

    let last = 0;
    let gone = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      gone = true;
      lost();
    };
    canvas.addEventListener("webglcontextlost", onLost);

    return {
      draw(frame, seconds) {
        if (gone) return;
        const w = Math.max(1, canvas.clientWidth);
        const h = Math.max(1, canvas.clientHeight);
        if (camera.aspect !== w / h || canvas.width !== Math.round(w * renderer.getPixelRatio())) {
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        }
        const pose = toVrm(frame);
        for (const name of VRM_EXPRESSIONS)
          vrm.expressionManager?.setValue(name, pose.expressions[name]);
        for (const name of bones) {
          const angles = pose.bones[name];
          if (angles) bone(name)?.rotation.set(...angles);
        }
        if (vrm.lookAt) {
          vrm.lookAt.yaw = pose.look.yaw;
          vrm.lookAt.pitch = pose.look.pitch;
        }
        vrm.update(last ? Math.min(0.05, seconds - last) : 0);
        last = seconds;
        renderer.render(scene, camera);
      },
      dispose() {
        gone = true;
        canvas.removeEventListener("webglcontextlost", onLost);
        VRMUtils.deepDispose(vrm.scene);
        renderer.dispose();
      },
    };
  } catch (error) {
    console.warn("AYRA: the model could not be loaded, so her portrait stays.", error);
    return null;
  }
}
