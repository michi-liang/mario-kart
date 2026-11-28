// One depth buffer serves all views. Static meshes are uploaded once per course.
export function createDepthLayer() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, depth: true });
  if (!gl) return null;
  const shader = (type, source) => {
    const result = gl.createShader(type);
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
    return result;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, `
    attribute vec3 point;
    attribute vec4 color;
    uniform vec2 lens;
    uniform mat4 camera;
    varying mediump vec4 tint;
    void main() {
      tint = color;
      vec3 p = (camera * vec4(point, 1.0)).xyz;
      gl_Position = vec4(p.xy * lens, p.z * 1.0005 - 0.60015, p.z);
    }`));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying mediump vec4 tint;
    void main() { gl_FragColor = vec4(tint.rgb * tint.a, tint.a); }`));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const buffer = gl.createBuffer();
  const lens = gl.getUniformLocation(program, 'lens');
  const cameraUniform = gl.getUniformLocation(program, 'camera');
  gl.useProgram(program);
  const attributes = ['point', 'color'].map(attribute => gl.getAttribLocation(program, attribute));
  for (const index of attributes) gl.enableVertexAttribArray(index);
  function bind(data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    for (const [i, index] of attributes.entries()) gl.vertexAttribPointer(index, 3 + i, gl.FLOAT, false, 28, i * 12);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const colors = new Map();
  const staticBuffers = new WeakMap();
  const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  const transform = new Float32Array(16);
  let vertices = new Float32Array(65536);

  function pack(faces) {
    let used = 0;
    for (const { points, color, opacity = 1 } of faces) {
      let rgb = colors.get(color);
      if (!rgb) {
        const hex = color.length === 4 ? [...color.slice(1)].map(ch => ch.repeat(2)).join('') : color.slice(1, 7);
        const raw = Number.parseInt(hex, 16);
        rgb = [(raw >> 16) / 255, ((raw >> 8) & 255) / 255, (raw & 255) / 255];
        colors.set(color, rgb);
      }
      const size = used + (points.length - 2) * 21;
      if (size > vertices.length) {
        const expanded = new Float32Array(Math.max(size, vertices.length * 2));
        expanded.set(vertices);
        vertices = expanded;
      }
      for (let i = 1; i + 1 < points.length; i++) {
        for (let j = 0; j < 3; j++) {
          const p = points[j === 0 ? 0 : i + j - 1];
          vertices[used++] = p[0];
          vertices[used++] = p[1];
          vertices[used++] = p[2];
          vertices[used++] = rgb[0];
          vertices[used++] = rgb[1];
          vertices[used++] = rgb[2];
          vertices[used++] = opacity;
        }
      }
    }
    return vertices.subarray(0, used);
  }

  function drawBatch(faces) {
    if (!faces.length) return;
    const data = pack(faces);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 7);
  }

  function drawStatic(scene, view) {
    let stored = staticBuffers.get(scene);
    if (!stored) {
      const mesh = [...scene.terrain, ...scene.road].flatMap(group => group.faces);
      const data = pack(mesh);
      stored = { buffer: gl.createBuffer(), count: data.length / 7 };
      staticBuffers.set(scene, stored);
      gl.bindBuffer(gl.ARRAY_BUFFER, stored.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    }
    const { x, y, z, rx, ry, rz, ux, uy, uz, fx, fy, fz } = view;
    transform.set([rx, ux, fx, 0, ry, uy, fy, 0, rz, uz, fz, 0,
      -(rx * x + ry * y + rz * z), -(ux * x + uy * y + uz * z), -(fx * x + fy * y + fz * z), 1]);
    gl.uniformMatrix4fv(cameraUniform, false, transform);
    bind(stored.buffer);
    gl.drawArrays(gl.TRIANGLES, 0, stored.count);
  }

  function draw(faces, width, height, focal, destination, pixels, scene, view) {
    if (gl.isContextLost()) return false;
    if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
      [canvas.width, canvas.height] = pixels;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(lens, 2 * focal / width, 2 * focal / height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (scene) drawStatic(scene, view);
    gl.uniformMatrix4fv(cameraUniform, false, identity);
    bind(buffer);
    const firstTransparent = faces.findIndex(face => face.opacity < 1);
    if (firstTransparent < 0) drawBatch(faces);
    else {
      const transparent = faces.filter(face => face.opacity < 1).map(face => ({
        face, depth: face.points.reduce((sum, point) => sum + point[2], 0) / face.points.length,
      })).sort((a, b) => b.depth - a.depth);
      drawBatch(faces.filter(face => !(face.opacity < 1)));
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      drawBatch(transparent.map(({ face }) => face));
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    destination.drawImage(canvas, 0, 0, width, height);
    return true;
  }
  return { draw, available: () => !gl.isContextLost() };
}
