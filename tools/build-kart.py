"""Build the original Sprint kart. Run Blender with --background --python tools/build-kart.py."""

import json
from math import cos, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets" / "karts"

# The first four materials are recolored by the browser using the driver's livery.
PALETTE = {
    "body": ("#168b90", 0.31, 0.31),
    "accent": ("#ffc965", 0.18, 0.34),
    "light": ("#9ffaf4", 0.16, 0.28),
    "trim": ("#26334a", 0.25, 0.43),
    "rubber": ("#17202b", 0.04, 0.77),
    "tread": ("#0d131b", 0.0, 0.92),
    "metal": ("#9db3c6", 0.70, 0.32),
    "dark": ("#202834", 0.25, 0.59),
    "seat": ("#343e52", 0.03, 0.65),
    "tail": ("#ff694f", 0.11, 0.38),
    "ceramic": ("#efede0", 0.12, 0.48),
    "silver": ("#ccd9e8", 0.62, 0.30),
}


class Mesh:
    def __init__(self):
        self.vertices = []
        self.faces = []

    def face(self, points, material):
        indices = []
        for point in points:
            point = tuple(round(value, 4) for value in point)
            if point not in self.vertices:
                self.vertices.append(point)
            indices.append(self.vertices.index(point))
        self.faces.append([list(reversed(indices)), material])

    def loft(self, rings, materials, caps=True):
        for row, (a, b) in enumerate(zip(rings, rings[1:])):
            for i in range(len(a)):
                j = (i + 1) % len(a)
                material = materials(row, i) if callable(materials) else materials
                self.face((a[i], a[j], b[j], b[i]), material)
        if caps:
            self.face(reversed(rings[0]), materials(0, 0) if callable(materials) else materials)
            self.face(rings[-1], materials(len(rings) - 2, 0) if callable(materials) else materials)

    def case(self, rings, materials):
        sections = []
        for z, x, width, base, top in rings:
            bevel = min(0.09, width * 0.35)
            shoulder = min(0.075, (top - base) * 0.3)
            outline = [
                (-width + bevel, base), (width - bevel, base),
                (width, base + shoulder), (width, top - shoulder),
                (width - bevel, top), (-width + bevel, top),
                (-width, top - shoulder), (-width, base + shoulder),
            ]
            sections.append([(x + across, y, z) for across, y in outline])
        self.loft(sections, materials)

    def pipe(self, a, b, radius, material, sides=8):
        direction = (Vector(b) - Vector(a)).normalized()
        right = direction.cross(Vector((0, 0, 1)))
        if right.length < 0.02:
            right = direction.cross(Vector((0, 1, 0)))
        right.normalize()
        up = direction.cross(right)
        self.loft([
            [Vector(p) + radius * (cos(i * tau / sides) * right + sin(i * tau / sides) * up)
             for i in range(sides)]
            for p in (a, b)
        ], material)

    def capsule(self, sections, material):
        outline = [(-0.35, -1), (0.35, -1), (0.80, -0.76), (1, -0.25), (1, 0.32),
                   (0.79, 0.77), (0.36, 1), (-0.36, 1), (-0.79, 0.77), (-1, 0.32),
                   (-1, -0.25), (-0.80, -0.76)]
        self.loft([[(x * width, y + rise * height, z) for x, rise in outline]
                   for z, width, y, height in sections], material)


def chassis():
    mesh = Mesh()
    mesh.case([(-1.51, 0, 0.50, 0.23, 0.47), (-1.12, 0, 0.65, 0.22, 0.62),
               (-0.46, 0, 0.67, 0.20, 0.61), (0.34, 0, 0.60, 0.20, 0.57),
               (0.94, 0, 0.52, 0.22, 0.63), (1.42, 0, 0.45, 0.25, 0.65),
               (1.61, 0, 0.32, 0.27, 0.50)],
              lambda row, edge: "body" if edge in (2, 3, 4, 5, 6) else "trim")
    mesh.capsule([(0.26, 0.36, 0.73, 0.22), (0.66, 0.53, 0.76, 0.24),
                  (1.18, 0.58, 0.68, 0.24), (1.52, 0.47, 0.59, 0.19),
                  (1.65, 0.29, 0.54, 0.12)],
                 lambda row, edge: "body" if 3 <= edge <= 9 else "trim")
    mesh.face([(-0.14, 1.01, 0.65), (0.14, 1.01, 0.65),
               (0.09, 0.934, 1.17), (-0.09, 0.934, 1.17)], "ceramic")
    mesh.face([(-0.11, 0.937, 1.17), (0.11, 0.937, 1.17),
               (0.072, 0.800, 1.49), (-0.072, 0.800, 1.49)], "accent")
    mesh.case([(-0.69, 0, 0.38, 0.53, 1.29), (-0.56, 0, 0.38, 0.53, 1.27),
               (-0.19, 0, 0.36, 0.50, 0.66)], "seat")
    mesh.case([(-1.41, 0, 0.49, 0.41, 0.64), (-0.85, 0, 0.49, 0.41, 0.72)], "dark")
    for z in [-1.29, -1.17, -1.05, -0.93]:
        mesh.face([(-0.18, 0.72, z), (0.18, 0.72, z), (0.18, 0.76, z + 0.035),
                   (-0.18, 0.76, z + 0.035)], "metal")
    for side in (-1, 1):
        mesh.case([(-0.83, side * 0.66, 0.23, 0.26, 0.68), (-0.60, side * 0.72, 0.32, 0.23, 0.84),
                   (-0.13, side * 0.76, 0.30, 0.22, 0.78), (0.37, side * 0.70, 0.25, 0.28, 0.60),
                   (0.65, side * 0.56, 0.14, 0.34, 0.50)],
                  lambda row, edge: "accent" if edge in (3, 5) else "ceramic" if edge == 4 else "body")
        mesh.pipe((side * 0.39, 0.39, -1.31), (side * 0.53, 0.43, -1.68), 0.077, "metal")
        mesh.pipe((side * 0.53, 0.43, -1.679), (side * 0.534, 0.431, -1.69), 0.054, "dark")
        lens = side * 0.53
        mesh.pipe((lens, 0.64, -1.53), (lens, 0.64, -1.62), 0.153, "trim")
        mesh.pipe((lens, 0.64, -1.62), (lens, 0.64, -1.632), 0.112, "tail")
        mesh.face([(side * 0.17, 0.81, 1.48), (side * 0.29, 0.78, 1.50),
                   (side * 0.43, 0.82, 1.32), (side * 0.27, 0.89, 1.30)], "light")
        mesh.pipe((side * 0.46, 0.31, 0.81), (side * 0.91, 0.38, 0.98), 0.052, "metal", 6)
        mesh.pipe((side * 0.49, 0.37, 1.12), (side * 0.86, 0.39, 1.00), 0.028, "dark", 5)
    mesh.pipe((-0.92, 0.48, -0.98), (0.92, 0.48, -0.98), 0.066, "metal")
    mesh.capsule([(1.37, 0.55, 0.33, 0.12), (1.52, 0.84, 0.36, 0.18),
                  (1.69, 0.76, 0.39, 0.16), (1.79, 0.51, 0.41, 0.10)], "silver")
    mesh.capsule([(-1.78, 0.49, 0.38, 0.10), (-1.68, 0.83, 0.37, 0.16),
                  (-1.43, 0.89, 0.36, 0.16), (-1.30, 0.67, 0.35, 0.14)], "trim")
    mesh.capsule([(-1.66, 0.63, 0.76, 0.16), (-1.52, 0.74, 0.70, 0.20),
                  (-1.18, 0.61, 0.62, 0.17)], "body")
    mesh.pipe((0, 0.74, 0.33), (0, 0.98, 0.12), 0.046, "metal")
    wheel = [(0.28 * cos(i * tau / 8), 1.0 + 0.16 * sin(i * tau / 8),
              0.17 + 0.076 * sin(i * tau / 8)) for i in range(8)]
    for i in range(8):
        mesh.pipe(wheel[i], wheel[(i + 1) % 8], 0.037, "dark", 4)
    return mesh


def tire():
    mesh = Mesh()
    # Unit tire on the X axle, with the hub on its positive side.
    sections = [(-0.47, 0.71), (-0.50, 0.84), (-0.36, 1), (0.36, 1),
                (0.50, 0.84), (0.52, 0.66), (0.45, 0.49), (0.56, 0.21)]
    rings = [[(x, radius * cos(i * tau / 12), radius * sin(i * tau / 12))
              for i in range(12)] for x, radius in sections]
    mesh.loft(rings, lambda row, edge: (
        ("tread" if edge % 3 == 0 else "rubber") if row == 2 else
        "metal" if row == 5 else ("trim" if edge % 2 else "metal") if row == 6 else "rubber"),
        caps=False)
    mesh.face(reversed(rings[0]), "rubber")
    mesh.face(rings[-1], "accent")
    return mesh


def glider():
    mesh = Mesh()
    for side in (-1, 1):
        ridge = (0, 0.41, 0.61)
        leading = (side * 2.00, 0.20, 0.03)
        tip = (side * 4.08, -0.23, -1.07)
        trailing = (side * 2.30, -0.08, -1.33)
        root = (0, 0.05, -1.48)
        mesh.face([ridge, leading, trailing, root], "body")
        mesh.face([leading, tip, trailing], "accent")
        mesh.face([ridge, root, (side * 0.38, 0.10, -1.17), (side * 0.54, 0.36, 0.48)], "ceramic")
        mesh.pipe((side * 0.4, -0.31, -0.4), leading, 0.037, "metal", 4)
    return mesh


def linear(color):
    values = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values]


def blender_point(point):
    x, y, z = point
    return x, -z, y


def add_object(name, geometry, materials, transform=lambda p: p, position=(0, 0, 0)):
    data = bpy.data.meshes.new(name)
    data.from_pydata([blender_point(transform(p)) for p in geometry.vertices],
                     [], [face for face, _ in geometry.faces])
    for material in materials.values():
        data.materials.append(material)
    for polygon, (_, key) in zip(data.polygons, geometry.faces):
        polygon.material_index = list(materials).index(key)
    edit = bmesh.new()
    edit.from_mesh(data)
    bmesh.ops.recalc_face_normals(edit, faces=list(edit.faces))
    edit.to_mesh(data)
    edit.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = blender_point(position)
    obj.select_set(True)
    return obj


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    ASSETS.mkdir(parents=True, exist_ok=True)
    materials = {}
    for name, (hex_color, metallic, roughness) in PALETTE.items():
        material = bpy.data.materials.new(name.capitalize())
        material.use_nodes = True
        material.diffuse_color = (*linear(hex_color), 1)
        shader = material.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = material.diffuse_color
        shader.inputs["Metallic"].default_value = metallic
        shader.inputs["Roughness"].default_value = roughness
        if name in ("light", "tail"):
            shader.inputs["Emission Color"].default_value = material.diffuse_color
            shader.inputs["Emission Strength"].default_value = 0.45
        materials[name] = material

    body, wheel, wing = chassis(), tire(), glider()
    body_obj = add_object("Sprint chassis", body, materials)
    for side, suffix in [(-1, "L"), (1, "R")]:
        for axle, key in [(-1, "Rear"), (1, "Front")]:
            radius, width = (0.54, 0.52) if axle == -1 else (0.42, 0.40)
            add_object(f"{key} wheel {suffix}", wheel, materials,
                       lambda p: (p[0] * width * side, p[1] * radius, p[2] * radius),
                       (1.08 * side, radius, 0.98 * axle))
    add_object("Flight wing", wing, materials, position=(0, 3.16, -0.28))
    mast = Mesh()
    mast.pipe((0, 0.65, -0.53), (0, 3.18, -0.33), 0.052, "metal")
    add_object("Flight mast", mast, materials)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.export_scene.gltf(filepath=str(ASSETS / "sprint.glb"), export_format="GLB", use_selection=True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.shading.color_type = "MATERIAL"
                space.region_3d.view_distance = 8.8
                space.region_3d.view_location = (0, 0, 1.2)
                space.region_3d.view_rotation = Vector((5, 8, -5)).to_track_quat('-Z', 'Y')
    bpy.ops.wm.save_as_mainfile(filepath=str(ASSETS / "sprint.blend"))

    browser = ROOT / "public" / "kart-model.js"
    with browser.open("w", encoding="utf-8", newline="\n") as file:
        file.write("// Generated by tools/build-kart.py. Edit the Blender build source.\n")
        for name, mesh in (("chassis", body), ("tire", wheel), ("glider", wing)):
            file.write(f"export const {name} = {{\n")
            file.write("  vertices: [\n" + "".join(f"    {json.dumps(p)},\n" for p in mesh.vertices) + "  ],\n")
            file.write("  faces: [\n")
            for indices, material in mesh.faces:
                a, b, c = [Vector(mesh.vertices[i]) for i in indices[:3]]
                normal = (b - a).cross(c - a).normalized()
                shade = 3 if material in ("light", "tail") else round(
                    3 * (0.94 * abs(normal.y) + 0.32 * abs(normal.z)))
                file.write(f"    {json.dumps([indices, material, shade])},\n")
            file.write("  ],\n};\n")


if __name__ == "__main__":
    main()
