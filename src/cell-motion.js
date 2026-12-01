export const gateLine = 2.14;
export const operatorStance = {x:.32, z:1.34};
const outside = {x:.32, z:2.91};

export function ramp(value) {
  const t = Math.max(0, Math.min(1, value));
  return t*t*(3-2*t);
}

export function accessMotion(key, progress, open, start = operatorStance) {
  if (key === 'enter') {
    const travel = ramp((progress-.38)/.62);
    return {
      gate: ramp(progress/.38),
      x: outside.x,
      z: outside.z+(operatorStance.z-outside.z)*travel,
      stride: 1.57*travel,
      facing: Math.PI,
    };
  }
  if (key === 'exit') {
    const center = ramp(progress/.25);
    const travel = ramp((progress-.25)/.48);
    const gate = 1-ramp((progress-.73)/.27);
    return {
      gate,
      x: start.x+(outside.x-start.x)*center,
      z: start.z+(operatorStance.z-start.z)*center+(outside.z-operatorStance.z)*travel,
      stride: Math.abs(start.x-outside.x)*center+1.57*travel,
      facing: Math.PI*(1-ramp(progress/.22))+Math.PI*ramp((progress-.73)/.27),
    };
  }
  return {gate:Number(open),...(open?operatorStance:outside),stride:0,facing:Math.PI};
}
