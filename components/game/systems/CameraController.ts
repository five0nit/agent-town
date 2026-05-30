import * as Phaser from "phaser";
import {
  CAMERA_LERP,
  ZOOM_SENSITIVITY,
  ZOOM_DEFAULT,
  ZOOM_MIN,
  ZOOM_MAX,
  CAMERA_DRAG_THRESHOLD,
} from "@/lib/constants";

export class CameraController {
  private scene: Phaser.Scene;
  private playerSprite: Phaser.Physics.Arcade.Sprite;
  private pinchDistance: number | null = null;

  cameraDragging = false;
  cameraFollowing = true;
  mapWidth = 0;
  mapHeight = 0;

  constructor(
    scene: Phaser.Scene,
    playerSprite: Phaser.Physics.Arcade.Sprite,
    mapWidth: number,
    mapHeight: number,
  ) {
    this.scene = scene;
    this.playerSprite = playerSprite;
    this.mapWidth = mapWidth;
    this.mapHeight = mapHeight;
  }

  init() {
    const cam = this.scene.cameras.main;
    this.scene.input.addPointer(1);
    cam.setBackgroundColor("#1a1814");
    cam.setRoundPixels(true);
    cam.setZoom(ZOOM_DEFAULT);
    this.updateCameraBounds();
    cam.startFollow(this.playerSprite, true, CAMERA_LERP, CAMERA_LERP);

    this.scene.scale.on("resize", () => this.updateCameraBounds());
    this.initWheel(cam);
    this.initCameraDrag(cam);
  }

  private initWheel(cam: Phaser.Cameras.Scene2D.Camera) {
    const canvas = this.scene.game.canvas;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.ctrlKey ? e.deltaY * 3 : e.deltaY;
      const oldZoom = cam.zoom;
      const newZoom = Phaser.Math.Clamp(oldZoom - delta * ZOOM_SENSITIVITY, ZOOM_MIN, ZOOM_MAX);
      if (newZoom === oldZoom) return;

      if (!this.cameraFollowing) {
        const sx = e.offsetX / cam.scaleManager.displayScale.x;
        const sy = e.offsetY / cam.scaleManager.displayScale.y;
        this.zoomCameraAroundScreenPoint(cam, newZoom, sx, sy);
      } else {
        cam.setZoom(newZoom);
        this.updateCameraBounds();
      }
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    this.scene.events.once("shutdown", () => canvas.removeEventListener("wheel", onWheel));
  }

  private zoomCameraAroundScreenPoint(
    cam: Phaser.Cameras.Scene2D.Camera,
    nextZoom: number,
    screenX: number,
    screenY: number,
  ) {
    const oldZoom = cam.zoom;
    if (nextZoom === oldZoom) return;

    const worldBefore = cam.getWorldPoint(screenX, screenY);
    cam.setZoom(nextZoom);
    this.updateCameraBounds();
    const worldAfter = cam.getWorldPoint(screenX, screenY);
    cam.scrollX += worldBefore.x - worldAfter.x;
    cam.scrollY += worldBefore.y - worldAfter.y;
  }

  private getActiveTouchPointers(pointer: Phaser.Input.Pointer) {
    return [pointer, this.scene.input.pointer1, this.scene.input.pointer2].filter(
      (candidate, index, all): candidate is Phaser.Input.Pointer =>
        Boolean(candidate) &&
        candidate.isDown &&
        all.findIndex((item) => item?.id === candidate.id) === index,
    );
  }

  private resetPinchState() {
    this.pinchDistance = null;
  }

  private handlePinchZoom(cam: Phaser.Cameras.Scene2D.Camera, pointer: Phaser.Input.Pointer) {
    const activePointers = this.getActiveTouchPointers(pointer);
    if (activePointers.length < 2) {
      this.resetPinchState();
      return false;
    }

    const [first, second] = activePointers;
    const dx = second.x - first.x;
    const dy = second.y - first.y;
    const distance = Math.hypot(dx, dy);
    const midpointX = (first.x + second.x) / 2;
    const midpointY = (first.y + second.y) / 2;

    if (this.pinchDistance == null) {
      this.pinchDistance = distance;
      return true;
    }

    if (this.cameraFollowing) {
      cam.stopFollow();
      this.cameraFollowing = false;
    }

    const zoomFactor = distance / this.pinchDistance;
    const nextZoom = Phaser.Math.Clamp(cam.zoom * zoomFactor, ZOOM_MIN, ZOOM_MAX);
    this.zoomCameraAroundScreenPoint(cam, nextZoom, midpointX, midpointY);
    this.pinchDistance = distance;
    return true;
  }

  initCameraDrag(cam: Phaser.Cameras.Scene2D.Camera) {
    let lastX = 0;
    let lastY = 0;

    const isDragPointerActive = (pointer: Phaser.Input.Pointer) => pointer.isDown;

    this.scene.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (isDragPointerActive(pointer)) {
        this.cameraDragging = true;
        lastX = pointer.x;
        lastY = pointer.y;
      }
    });

    this.scene.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (this.handlePinchZoom(cam, pointer)) {
        this.cameraDragging = false;
        return;
      }
      if (!this.cameraDragging || !isDragPointerActive(pointer)) return;

      const dx = lastX - pointer.x;
      const dy = lastY - pointer.y;
      lastX = pointer.x;
      lastY = pointer.y;

      if (Math.abs(dx) > CAMERA_DRAG_THRESHOLD || Math.abs(dy) > CAMERA_DRAG_THRESHOLD) {
        if (this.cameraFollowing) {
          cam.stopFollow();
          this.cameraFollowing = false;
        }
        cam.scrollX += dx / cam.zoom;
        cam.scrollY += dy / cam.zoom;
      }
    });

    this.scene.input.on("pointerup", () => {
      this.cameraDragging = false;
      this.resetPinchState();
    });

    this.scene.input.on("pointerupoutside", () => {
      this.cameraDragging = false;
      this.resetPinchState();
    });
  }

  resumeCameraFollow() {
    if (!this.cameraFollowing) {
      this.scene.cameras.main.startFollow(this.playerSprite, true, CAMERA_LERP, CAMERA_LERP);
      this.cameraFollowing = true;
    }
  }

  /** Recalculate camera bounds so the map is centered when viewport > map at current zoom. */
  updateCameraBounds() {
    const cam = this.scene.cameras.main;
    const viewW = cam.width / cam.zoom;
    const viewH = cam.height / cam.zoom;
    const mw = this.mapWidth;
    const mh = this.mapHeight;

    const bx = viewW > mw ? -(viewW - mw) / 2 : 0;
    const by = viewH > mh ? -(viewH - mh) / 2 : 0;
    const bw = viewW > mw ? viewW : mw;
    const bh = viewH > mh ? viewH : mh;

    cam.setBounds(bx, by, bw, bh);
  }
}
