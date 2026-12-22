// One instance per solid cell or hairline. Canvas2D fallback for devices without WebGL2.
export function squares(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false })
  const ctx = gl ? null : canvas.getContext('2d')!
  const buf = new Float32Array(8 * 120000)
  let index = 0
  const colors = new Map<string, number[]>()
  let screen: WebGLUniformLocation | null = null
  if (gl) {
    const program = gl.createProgram()!
    for (const [type, code] of [
      [
        gl.VERTEX_SHADER,
        `#version 300 es
 layout(location=0) in vec4 rect;layout(location=1) in vec4 color;
 uniform vec2 screen;out vec4 tint;
 void main(){vec2 corner=vec2(gl_VertexID%2,gl_VertexID/2);
 gl_Position=vec4((rect.xy+corner*rect.zw)/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);tint=color;}`,
      ],
      [
        gl.FRAGMENT_SHADER,
        `#version 300 es
 precision mediump float;in vec4 tint;out vec4 frag;void main(){frag=tint;}`,
      ],
    ] as const) {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, code)
      gl.compileShader(sh)
      gl.attachShader(program, sh)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    screen = gl.getUniformLocation(program, 'screen')
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribDivisor(i, 1)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16)
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  }
  function flush() {
    if (!gl || !index) return
    gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, index), gl.STREAM_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, index / 8)
    index = 0
  }
  function rect(x: number, y: number, w: number, h: number, c: string, a = 1) {
    if (ctx) {
      ctx.globalAlpha = a
      ctx.fillStyle = c
      ctx.fillRect(x, y, w, h)
      return
    }
    let rgb = colors.get(c)
    if (!rgb) {
      rgb = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
      colors.set(c, rgb)
    }
    if (index === buf.length) flush()
    buf[index++] = x
    buf[index++] = y
    buf[index++] = w
    buf[index++] = h
    buf[index++] = rgb[0]
    buf[index++] = rgb[1]
    buf[index++] = rgb[2]
    buf[index++] = a
  }
  return {
    rect,
    flush,
    resize(w: number, h: number) {
      const scale = Math.min(2, devicePixelRatio)
      if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
        canvas.width = Math.round(w * scale)
        canvas.height = Math.round(h * scale)
      }
      ctx?.setTransform(scale, 0, 0, scale, 0, 0)
      gl?.viewport(0, 0, canvas.width, canvas.height)
      gl?.uniform2f(screen, w, h)
    },
  }
}
