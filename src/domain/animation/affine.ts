// SVG order [a, b, c, d, tx, ty] maps a point in layer space into its parent.
export type Affine = [number, number, number, number, number, number];
export const identity: Affine = [1, 0, 0, 1, 0, 0];

export function compose([a,b,c,d,x,y]: Affine, [e,f,g,h,u,v]: Affine): Affine {
  return [a*e+c*f, b*e+d*f, a*g+c*h, b*g+d*h, a*u+c*v+x, b*u+d*v+y];
}

export function inverse([a,b,c,d,x,y]: Affine): Affine | null {
  const det = a*d-b*c;
  if (Math.abs(det) < 1e-10) return null;
  return [d/det,-b/det,-c/det,a/det,(c*y-d*x)/det,(b*x-a*y)/det];
}

export function aroundPivot(x: number, y: number, rotation: number, sx: number, sy: number, px: number, py: number): Affine {
  const angle = rotation * Math.PI / 180;
  const a = Math.cos(angle)*sx, b = Math.sin(angle)*sx;
  const c = -Math.sin(angle)*sy, d = Math.cos(angle)*sy;
  return [a,b,c,d,x+px-a*px-c*py,y+py-b*px-d*py];
}

export function previewMatrix([a,b,c,d,x,y]: Affine, zoom: number) {
  return [a,b,0,0,c,d,0,0,0,0,1,0,x*zoom,y*zoom,0,1];
}
