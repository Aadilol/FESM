import { clamp, makeCloud } from './geometry.ts'

export interface Frame {
  intensity: number[]
  cx: number
  cy: number
  radius: number
  yaw: number
  pitch: number
  time: number
  selected: number
  dpr: number
}

const vertex = `
attribute vec3 position;
attribute vec2 pixel;
attribute vec3 cluster;
uniform vec4 rot;
uniform vec2 center, screen;
uniform float radius, time, selected;
uniform float levels[20];
varying vec3 color;

void main(){
  vec3 p = position;
  float depth = p.z*rot.x - p.x*rot.y;
  vec3 q = vec3(p.x*rot.x + p.z*rot.y, depth*rot.w - p.y*rot.z, depth*rot.z+p.y*rot.w);
  float dist = cluster.x;
  float phase = time*1.75-cluster.y*7.4-dist*17.;
  float pulse = (sin(phase)+1.)*.5;
  float level = levels[int(cluster.y)];
  float wave = exp(-dist*dist*7.)*pulse*(.28+level*1.25);
  float focus = 1.-step(.5,abs(cluster.y-selected));
  float glow = pow(1.-max(q.z,0.),3.);
  float spark = smoothstep(.96,1.,sin(cluster.z*327.+time*2.5));
  float strength = pixel.x*(.87-.29*q.y-.15*q.x+glow*.9+spark*.54+wave*.68+focus*.5);
  color = mix(vec3(.003,.037,.18),vec3(.015,.30,1.),smoothstep(.04,.72,strength));
  color = mix(color,vec3(.34,.79,1.),smoothstep(.65,1.23,strength));
  color = mix(color,vec3(.94,1.,1.),smoothstep(1.22,1.65,strength));
  color *= level > 0. ? .73 + level*.44 : .14;
  color += glow*vec3(.04,.18,.34);
  if(selected>=0. && focus<.5) color *= .34;
  vec2 xy = center + q.xy*radius*(1.+.012*wave+.006*cluster.z+focus*.028*cluster.z);
  gl_Position = vec4((xy/screen*2.-1.)*vec2(1.,-1.), q.z < 0. ? 2. : 0., 1.);
  gl_PointSize = max(1.,radius*.0127*pixel.y*(.88 + .16*q.z+.15*wave+.14*spark));
}`

const fragment = `
precision mediump float;
varying vec3 color;
void main(){ gl_FragColor = vec4(color,1.); }`

export function createRenderer(canvas: HTMLCanvasElement) {
  const cloud = makeCloud()
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false })
  if (!gl) return softwareRenderer(canvas, cloud)

  function compile(kind: number, code: string) {
    const shader = gl!.createShader(kind)!
    gl!.shaderSource(shader, code)
    gl!.compileShader(shader)
    if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) throw Error(gl!.getShaderInfoLog(shader)!)
    return shader
  }
  const program = gl.createProgram()!
  const vs = compile(gl.VERTEX_SHADER, vertex),
    fs = compile(gl.FRAGMENT_SHADER, fragment)
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!)
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, cloud, gl.STATIC_DRAW)
  for (const [name, count, offset] of [
    ['position', 3, 0],
    ['pixel', 2, 3],
    ['cluster', 3, 5],
  ] as const) {
    const loc = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, count, gl.FLOAT, false, 32, offset * 4)
  }
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const levels = uniform('levels[0]')
  const rot = uniform('rot'),
    center = uniform('center'),
    screen = uniform('screen')
  const r = uniform('radius'),
    t = uniform('time'),
    s = uniform('selected')
  return {
    draw({ yaw, pitch, cx, cy, radius, time, selected, dpr, intensity }: Frame) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform4f(rot, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch))
      gl.uniform2f(screen, canvas.width, canvas.height)
      gl.uniform2f(center, cx * dpr, cy * dpr)
      gl.uniform1f(r, radius * dpr)
      gl.uniform1f(t, time)
      gl.uniform1f(s, selected)
      gl.uniform1fv(levels, intensity)
      gl.drawArrays(gl.POINTS, 0, cloud.length / 8)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}

function softwareRenderer(canvas: HTMLCanvasElement, cloud: Float32Array) {
  const ctx = canvas.getContext('2d')!
  const palette = Array.from({ length: 128 }, (_, i) => {
    const k = i / 80
    return (
      'rgb(' +
      Math.round(5 + Math.max(0, k - 0.84) * 270) +
      ',' +
      Math.round(9 + 135 * k) +
      ',' +
      Math.round(41 + Math.min(214, k * 300)) +
      ')'
    )
  })
  return {
    draw({ yaw, pitch, cx, cy, radius, time, selected, dpr, intensity }: Frame) {
      const a = Math.cos(yaw),
        b = Math.sin(yaw),
        c = Math.cos(pitch),
        d = Math.sin(pitch)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      for (let i = 0; i < cloud.length; i += 8) {
        const depth = cloud[i + 2] * a - cloud[i] * b
        const z = depth * c + cloud[i + 1] * d
        if (z < 0) continue
        const x = cloud[i] * a + cloud[i + 2] * b,
          y = depth * d - cloud[i + 1] * c
        const dist = cloud[i + 5],
          group = cloud[i + 6],
          seed = cloud[i + 7]
        const wave =
          Math.exp(-dist * dist * 7) * (0.5 + 0.5 * Math.sin(time * 1.75 - group * 7.4 - dist * 17))
        const bright =
          cloud[i + 3] *
          (intensity[group] ? 0.72 + 0.51 * intensity[group] : 0.14) *
          (0.85 -
            0.29 * y -
            0.15 * x +
            (1 - z) ** 3 +
            wave * 0.75 +
            (Math.sin(seed * 327 + time * 2.5) > 0.96 ? 0.4 : 0))
        const size = Math.max(1, Math.round(radius * dpr * 0.0127 * cloud[i + 4]))
        const R =
          radius * dpr * (1 + 0.012 * wave + 0.006 * seed + (selected === group ? 0.028 * seed : 0))
        ctx.fillStyle =
          palette[clamp(Math.floor(bright * (selected < 0 || selected === group ? 80 : 32)), 0, 127)]
        ctx.fillRect(
          Math.round(cx * dpr + x * R - size / 2),
          Math.round(cy * dpr + y * R - size / 2),
          size,
          size,
        )
      }
    },
    dispose() {},
  }
}
