import {
  BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  RawShaderMaterial,
} from "three";
import type { MapTrace } from "./map-shapes.js";
import type { AtlasPoints } from "./atlas.js";

export function traceBatch(uniforms: {
  uCenter: { value: number[] };
  uZoom: { value: number };
  uViewport: { value: number[] };
  uPalette: { value: Float32Array };
  uStrength: { value: Float32Array };
  uRing: { value: number[] };
}) {
  const highlight = { value: -1 };
  const hover = { value: -1 };
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { ...uniforms, uActiveRow: highlight, uHoverRow: hover },
    vertexShader: `precision highp float;
in vec3 position; in float aSize; in vec4 aEnds; in vec4 aProtein;
uniform vec2 uCenter,uViewport; uniform float uZoom;
uniform int uActiveRow,uHoverRow; uniform vec3 uPalette[16],uRing; uniform float uStrength[16];
out vec2 local; flat out float extent, radius, strength; flat out vec3 colour;
void main(){
  vec2 a=aEnds.xy*(aSize*.5), b=aEnds.zw*(aSize*.5);
  vec2 edge=b-a; extent=length(edge);
  vec2 along=extent>0.?edge/extent:vec2(1.,0.);
  int row=int(aProtein.w);
  bool selected=row==uActiveRow||row==uHoverRow;
  strength=selected?1.:uStrength[int(aProtein.z)];
  radius=selected?1.25:.95;
  float endPad=radius+.55;
  local=vec2(mix(-endPad,extent+endPad,position.x),position.y*endPad);
  vec2 offset=a+along*local.x+vec2(-along.y,along.x)*local.y;
  colour=uPalette[int(aProtein.z)];
  // A hidden role's shape is moved outside the clip volume, so nothing is drawn.
  gl_Position=strength<=0.?vec4(2.,2.,2.,1.):vec4(((aProtein.xy-uCenter)*uZoom+offset)/(uViewport*.5),0.,1.);}`,
    fragmentShader: `precision highp float;
in vec2 local; flat in float extent,radius,strength;flat in vec3 colour;out vec4 outColour;
void main(){float d=length(vec2(local.x-clamp(local.x,0.,extent),local.y));
float aa=clamp(fwidth(d),.15,.7);float alpha=1.-smoothstep(radius-aa,radius+aa,d);
if(alpha<=0.)discard;outColour=vec4(colour,alpha*strength);}`,
  });
  const mesh = new Mesh(new InstancedBufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.visible = false;
  let bytes = 0;
  function set(shapes: readonly MapTrace[], points: AtlasPoints) {
    mesh.geometry.dispose();
    mesh.visible = shapes.length > 0;
    bytes = 0;
    const geo = new InstancedBufferGeometry();
    mesh.geometry = geo;
    if (!mesh.visible) return;
    const segments = shapes.reduce((n, s) => n + s.xyz.length / 3 - 1, 0);
    const protein = new Float32Array(4 * segments);
    const ends = new Int8Array(4 * segments);
    const sizes = new Uint8Array(segments);
    let offset = 0;
    for (const { row, xyz, size } of shapes) {
      for (let i = 3; i < xyz.length; i += 3) {
        protein.set(
          [points.x[row] as number, points.y[row] as number, points.category[row] as number, row],
          offset,
        );
        ends.set(
          [xyz[i - 3] as number, xyz[i - 2] as number, xyz[i] as number, xyz[i + 1] as number],
          offset,
        );
        sizes[offset / 4] = size;
        offset += 4;
      }
    }
    const corners = new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]);
    const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
    geo.setAttribute("position", new BufferAttribute(corners, 3));
    geo.setIndex(new BufferAttribute(indices, 1));
    geo.setAttribute("aEnds", new InstancedBufferAttribute(ends, 4, true));
    geo.setAttribute("aSize", new InstancedBufferAttribute(sizes, 1));
    geo.setAttribute("aProtein", new InstancedBufferAttribute(protein, 4));
    geo.instanceCount = segments;
    bytes =
      corners.byteLength +
      indices.byteLength +
      ends.byteLength +
      protein.byteLength +
      sizes.byteLength;
  }
  return {
    mesh,
    set,
    highlight,
    hover,
    bytes: () => bytes,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
