export const gateLine = 2.14;
export const operatorStance = {x:.32, z:1.12};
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
      stride: (outside.z-operatorStance.z)*travel,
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
      stride: Math.abs(start.x-outside.x)*center+(outside.z-operatorStance.z)*travel,
      facing: Math.PI*(1-ramp(progress/.22))+Math.PI*ramp((progress-.73)/.27),
    };
  }
  return {gate:Number(open),...(open?operatorStance:outside),stride:0,facing:Math.PI};
}

export const releaseAt = .84;

export function carryBetween(point, start, end, progress, clearance) {
  const height = Math.max(start.y,end.y)+clearance;
  if(progress < .2) {
    return point.copy(start).setY(start.y+(height-start.y)*ramp(progress/.2));
  }
  if(progress > .8) {
    return point.copy(end).setY(height+(end.y-height)*ramp((progress-.8)/.2));
  }
  return point.lerpVectors(start,end,ramp((progress-.2)/.6)).setY(height);
}

export function handlingFrame(progress, grip, release = releaseAt) {
  return {
    attached:progress >= grip && progress < release,
    travel:Math.max(0,Math.min(1,(progress-grip)/(release-grip))),
    reach:ramp(progress/grip)*(1-ramp((progress-release)/(1-release))),
  };
}

export const operatorReach = .66;
export const operatingLean = .34;
export const shoulderDimensions = {halfWidth:.13,height:1.37};

export function operatorCarryStance(point, home, pickup, progress, handling, grip) {
  const approach=ramp(progress/grip);
  const carry=ramp((handling.travel-.20)/.60);
  return point.copy(home).lerp(pickup,approach*(1-carry));
}

export function gloveTarget(target, operator, part, sign) {
  return target.set(operator.x-part.x+sign*.046,part.y+.035,operator.z-part.z);
}

export function walkingEnvelope(key, progress, carry, grip, exitingFromSide) {
  const step=t=>Math.sin(Math.PI*Math.max(0,Math.min(1,t)))**2;
  if(key==='enter') return step((progress-.38)/.62);
  if(key==='exit') return (exitingFromSide?step(progress/.25):0)+step((progress-.25)/.48);
  if(key==='unload') return step((carry-.20)/.60);
  return step(progress/grip)+step((carry-.20)/.60);
}
