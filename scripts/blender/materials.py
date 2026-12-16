"""
Material and mesh-building helpers for the dark cutaway room (Blender 5.3).
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler


def get_or_create_collection(name: str, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, collection_name: str = "Room"):
    col = get_or_create_collection(collection_name)
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def set_smooth(obj, smooth: bool = True):
    if obj.type != "MESH":
        return
    for poly in obj.data.polygons:
        poly.use_smooth = smooth


def add_bevel(obj, width: float = 0.008, segments: int = 2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(35.0)
    return mod


def apply_all_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for mod in list(obj.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            pass
    obj.select_set(False)


def box_uv(obj, scale: float = 1.0):
    """Simple cube-projection style UV unwrap in bmesh without needing 3D viewport context."""
    if obj.type != "MESH":
        return
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co * scale
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x + 0.5, co.y + 0.5)
            elif ax >= ay and ax >= az:
                loop[uv_layer].uv = (co.y + 0.5, co.z + 0.5)
            else:
                loop[uv_layer].uv = (co.x + 0.5, co.z + 0.5)
    bm.to_mesh(me)
    bm.free()


def planar_uv_bounds(obj, axis: str = "Z"):
    """Normalize UVs [0..1] along the two axes perpendicular to `axis`."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    coords = [v.co for v in bm.verts]
    if not coords:
        bm.free()
        return
    if axis == "Z":
        us = [c.x for c in coords]
        vs = [c.y for c in coords]
        get_uv = lambda c: (c.x, c.y)
    elif axis == "Y":
        us = [c.x for c in coords]
        vs = [c.z for c in coords]
        get_uv = lambda c: (c.x, c.z)
    else:  # X
        us = [c.y for c in coords]
        vs = [c.z for c in coords]
        get_uv = lambda c: (c.y, c.z)

    min_u, max_u = min(us), max(us)
    min_v, max_v = min(vs), max(vs)
    du = max(max_u - min_u, 1e-5)
    dv = max(max_v - min_v, 1e-5)
    for face in bm.faces:
        for loop in face.loops:
            u, v = get_uv(loop.vert.co)
            loop[uv_layer].uv = ((u - min_u) / du, (v - min_v) / dv)
    bm.to_mesh(me)
    bm.free()


def make_pbr_mat(
    name: str,
    color=(0.04, 0.05, 0.08, 1.0),
    roughness: float = 0.65,
    metallic: float = 0.0,
    emission=None,
    emission_strength: float = 0.0,
    alpha: float = 1.0,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Alpha"].default_value = alpha
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"
    return mat


def make_emissive_mat(name: str, color=(0.0, 0.9, 1.0, 1.0), strength: float = 3.2):
    return make_pbr_mat(
        name=name,
        color=(color[0] * 0.25, color[1] * 0.25, color[2] * 0.25, 1.0),
        roughness=0.25,
        metallic=0.0,
        emission=color,
        emission_strength=strength,
    )


def make_image_mat(
    name: str,
    img_path: str,
    roughness: float = 0.55,
    metallic: float = 0.0,
    emissive_strength: float = 0.0,
    tint=None,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.abspath(img_path), check_existing=True)

    if tint is not None:
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["B"].default_value = tint
        nt.links.new(tex.outputs["Color"], mix.inputs["A"])
        color_out = mix.outputs["Result"]
    else:
        color_out = tex.outputs["Color"]

    nt.links.new(color_out, bsdf.inputs["Base Color"])
    if emissive_strength > 0.0:
        nt.links.new(color_out, bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
    return mat


def create_box(
    name: str,
    size=(1.0, 1.0, 1.0),
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    mat=None,
    collection="Room",
    bevel: float = 0.0,
    bevel_segments: int = 2,
    parent=None,
):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation)
    link_obj(obj, collection)
    if parent is not None:
        obj.parent = parent
    if mat is not None:
        obj.data.materials.append(mat)
    box_uv(obj)
    if bevel > 0.0:
        add_bevel(obj, bevel, bevel_segments)
        apply_all_modifiers(obj)
        set_smooth(obj, True)
    return obj


def create_cylinder(
    name: str,
    radius: float = 0.1,
    depth: float = 0.2,
    vertices: int = 20,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    mat=None,
    collection="Room",
    bevel: float = 0.0,
    parent=None,
):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=vertices,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation)
    link_obj(obj, collection)
    if parent is not None:
        obj.parent = parent
    if mat is not None:
        obj.data.materials.append(mat)
    box_uv(obj)
    if bevel > 0.0:
        add_bevel(obj, bevel, 1)
        apply_all_modifiers(obj)
    set_smooth(obj, True)
    return obj


def create_uv_sphere(
    name: str,
    radius: float = 0.1,
    u_segments: int = 20,
    v_segments: int = 12,
    scale=(1.0, 1.0, 1.0),
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    mat=None,
    collection="Room",
    parent=None,
):
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_segments, v_segments=v_segments, radius=radius)
    bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation)
    link_obj(obj, collection)
    if parent is not None:
        obj.parent = parent
    if mat is not None:
        obj.data.materials.append(mat)
    box_uv(obj)
    set_smooth(obj, True)
    return obj


def create_empty(name: str, location=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0), collection="Room", parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = 0.1
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation)
    link_obj(obj, collection)
    if parent is not None:
        obj.parent = parent
    return obj
