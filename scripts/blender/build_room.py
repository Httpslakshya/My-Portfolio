"""
Master Blender 5.3 build script for Lakshya's "Dark Cutaway Room".
Generates textures, builds room shell + 3 zones, sets up Cycles OPTIX lighting,
bakes 2048px room shell lightmap, renders 3 preview shots, checks triangle budget,
saves .blend, and exports public/models/dark_room.glb.
"""

import os
import sys
import math
import bpy
import bmesh
from mathutils import Vector, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import textures
import materials
import zones_pc
import zones_chess
import zones_music
import zones_bed


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_cycles(samples: int = 48):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.refresh_devices()
    use_optix = any(d.type == "OPTIX" for d in prefs.devices)
    use_cuda = any(d.type == "CUDA" for d in prefs.devices)
    if use_optix:
        prefs.compute_device_type = "OPTIX"
        for d in prefs.devices:
            d.use = (d.type == "OPTIX")
        scene.cycles.device = "GPU"
    elif use_cuda:
        prefs.compute_device_type = "CUDA"
        for d in prefs.devices:
            d.use = (d.type == "CUDA")
        scene.cycles.device = "GPU"
    else:
        scene.cycles.device = "CPU"

    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3


def pack_box_faces_in_cell(obj, cx: int, cy: int, cols: int = 3, rows: int = 2):
    """Map all 6 faces of a box into a clean 3x2 non-overlapping grid inside cell (cx, cy) in [0,1]^2."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()

    cw = 1.0 / cols
    ch = 1.0 / rows
    pad = 0.008
    sub_w = (cw - 4 * pad) / 3.0
    sub_h = (ch - 3 * pad) / 2.0

    for fi, face in enumerate(bm.faces):
        col = fi % 3
        row = (fi // 3) % 2
        u0 = cx * cw + pad + col * (sub_w + pad)
        v0 = cy * ch + pad + row * (sub_h + pad)
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        pts = []
        for loop in face.loops:
            c = loop.vert.co
            if az >= ax and az >= ay:
                pts.append((c.x, c.y))
            elif ax >= ay and ax >= az:
                pts.append((c.y, c.z))
            else:
                pts.append((c.x, c.z))
        us = [p[0] for p in pts]
        vs = [p[1] for p in pts]
        du = max(max(us) - min(us), 1e-5)
        dv = max(max(vs) - min(vs), 1e-5)
        min_u, min_v = min(us), min(vs)
        for loop, (pu, pv) in zip(face.loops, pts):
            u = u0 + ((pu - min_u) / du) * sub_w
            v = v0 + ((pv - min_v) / dv) * sub_h
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(me)
    bm.free()


def build_room_shell(tex_paths: dict):
    col = "Room_Shell"

    # #0b0d14 near-black navy wall material (softer contrast)
    mat_wall = materials.make_pbr_mat("mat_room_wall", (0.022, 0.028, 0.045, 1.0), roughness=0.84, metallic=0.04)
    mat_floor = materials.make_image_mat("mat_room_floor", tex_paths["floor_planks"], roughness=0.70, metallic=0.05)
    mat_trim = materials.make_pbr_mat("mat_room_trim", (0.015, 0.019, 0.030, 1.0), roughness=0.60, metallic=0.18)
    mat_rug = materials.make_pbr_mat("mat_room_rug", (0.028, 0.034, 0.052, 1.0), roughness=0.92, metallic=0.0)
    mat_rug_edge = materials.make_pbr_mat("mat_rug_edge", (0.055, 0.12, 0.15, 1.0), roughness=0.78, metallic=0.1)

    # 5.2m wide x 6.2m long floor, 3.1m tall 4 cutaway-capable walls (auto-hidden per camera angle in Three.js)
    floor = materials.create_box("room_floor", size=(5.24, 6.24, 0.14), location=(0.0, 0.0, -0.07), mat=mat_floor, collection=col)
    wall_n = materials.create_box("room_wall_north", size=(5.48, 0.14, 3.24), location=(0.0, 3.17, 1.55), mat=mat_wall, collection=col)
    wall_s = materials.create_box("room_wall_south", size=(5.48, 0.14, 3.24), location=(0.0, -3.17, 1.55), mat=mat_wall, collection=col)
    wall_w = materials.create_box("room_wall_west", size=(0.14, 6.24, 3.24), location=(-2.67, 0.0, 1.55), mat=mat_wall, collection=col)
    wall_e = materials.create_box("room_wall_east", size=(0.14, 6.24, 3.24), location=(2.67, 0.0, 1.55), mat=mat_wall, collection=col)

    # Clean non-overlapping 2048px bake UV layout across all 5 shell objects
    pack_box_faces_in_cell(floor, 0, 0)
    pack_box_faces_in_cell(wall_n, 1, 0)
    pack_box_faces_in_cell(wall_s, 2, 0)
    pack_box_faces_in_cell(wall_w, 0, 1)
    pack_box_faces_in_cell(wall_e, 1, 1)

    # Baseboards
    materials.create_box("room_base_n", size=(5.20, 0.024, 0.09), location=(0.0, 3.088, 0.045), mat=mat_trim, collection=col)
    materials.create_box("room_base_s", size=(5.20, 0.024, 0.09), location=(0.0, -3.088, 0.045), mat=mat_trim, collection=col)
    materials.create_box("room_base_w", size=(0.024, 6.20, 0.09), location=(-2.588, 0.0, 0.045), mat=mat_trim, collection=col)
    materials.create_box("room_base_e", size=(0.024, 6.20, 0.09), location=(2.588, 0.0, 0.045), mat=mat_trim, collection=col)

    # Central dark rug tying the room together
    materials.create_box("room_rug", size=(2.20, 2.05, 0.012), location=(0.25, 0.25, 0.006), mat=mat_rug, collection=col, bevel=0.004)
    materials.create_box("room_rug_trim", size=(2.22, 2.07, 0.006), location=(0.25, 0.25, 0.003), mat=mat_rug_edge, collection=col)

    return [floor, wall_n, wall_s, wall_w, wall_e]


def add_light(name: str, ltype: str, location, rotation=(0, 0, 0), color=(1, 1, 1), energy=20.0, size=0.5, spot_deg=55.0, blend=0.45):
    ldata = bpy.data.lights.new(name=name + "_data", type=ltype)
    ldata.color = color
    ldata.energy = energy
    if ltype == "AREA":
        ldata.size = size
    elif ltype == "SPOT":
        ldata.spot_size = math.radians(spot_deg)
        ldata.spot_blend = blend
        ldata.shadow_soft_size = 0.08
    elif ltype == "POINT":
        ldata.shadow_soft_size = size
    obj = bpy.data.objects.new(name, ldata)
    obj.location = Vector(location)
    obj.rotation_euler = Euler(rotation)
    materials.link_obj(obj, "Lights")
    return obj


def aim_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def setup_lighting():
    # World ambient: balanced deep navy (softer contrast)
    world = bpy.data.worlds.new("DarkRoomWorld")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.026, 0.032, 0.054, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    # Zone 1: PC Setup (Cyan + Magenta, gentle wash)
    l_pc_c = add_light("light_pc_cyan", "AREA", (0.52, 2.72, 1.88), color=(0.14, 0.78, 0.92), energy=26.0, size=2.0)
    aim_at(l_pc_c, (0.52, 2.98, 1.30))

    l_pc_m = add_light("light_pc_magenta", "AREA", (0.25, 2.40, 0.72), color=(0.90, 0.24, 0.74), energy=15.0, size=1.4)
    aim_at(l_pc_m, (0.40, 2.10, 0.0))

    add_light("light_pc_tower", "POINT", (1.10, 2.52, 1.02), color=(0.20, 0.72, 0.92), energy=8.0, size=0.22)

    # Zone 2: Chess Corner (Soft Cool Teal spotlight + gentle Cosmo fill)
    l_chess = add_light("light_chess_spot", "SPOT", (-2.24, 0.15, 2.12), color=(0.28, 0.84, 0.92), energy=44.0, spot_deg=58.0, blend=0.55)
    aim_at(l_chess, (-1.74, 0.15, 0.72))

    add_light("light_cosmo_fill", "POINT", (-1.92, 0.15, 0.98), color=(0.48, 0.90, 0.48), energy=6.0, size=0.24)

    # Charging dock soft green floor glow
    add_light("light_dock_green", "POINT", (-1.68, 2.48, 0.52), color=(0.56, 0.94, 0.36), energy=8.5, size=0.24)

    # Zone 3: Music Corner (Cozy Warm Amber)
    add_light("light_amber_lamp", "POINT", (2.24, -1.18, 1.32), color=(1.0, 0.58, 0.22), energy=34.0, size=0.24)
    l_shelf = add_light("light_music_shelf", "AREA", (1.60, 1.08, 1.38), color=(1.0, 0.62, 0.28), energy=15.0, size=1.1)
    aim_at(l_shelf, (2.25, 1.08, 1.05))

    # Zone 4: Bed & Nightstand warm accent on South wall
    add_light("light_bed_warm", "POINT", (-1.58, -2.75, 0.78), color=(1.0, 0.64, 0.30), energy=16.0, size=0.25)

    # Overall soft architectural fill from room ceiling center
    l_key = add_light("light_room_key", "AREA", (0.0, 0.0, 3.05), color=(0.70, 0.78, 0.96), energy=170.0, size=4.0)
    aim_at(l_key, (0.0, 0.0, 0.50))


def bake_room_shell(shell_objs, out_dir: str):
    """Bake 2048x2048 combined Cycles lighting onto room_shell_baked.png and apply it."""
    bake_path = os.path.join(out_dir, "room_shell_baked.png")
    bake_img = bpy.data.images.new("room_shell_baked", width=2048, height=2048, alpha=False)

    # Temporarily attach an active Image Texture node for bake target on each shell material
    bake_nodes = []
    for mat in set(m for o in shell_objs for m in o.data.materials if m):
        nt = mat.node_tree
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = bake_img
        for n in nt.nodes:
            n.select = False
        node.select = True
        nt.nodes.active = node
        bake_nodes.append((mat, node))

    bpy.ops.object.select_all(action="DESELECT")
    for o in shell_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = shell_objs[0]

    scene = bpy.context.scene
    scene.cycles.samples = 48
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_diffuse = True
    scene.render.bake.use_pass_emit = False
    scene.render.bake.use_clear = True
    scene.render.bake.margin = 4

    print("Baking 2048x2048 room shell lightmap with Cycles...")
    bpy.ops.object.bake(type="COMBINED")

    bake_img.filepath_raw = bake_path
    bake_img.file_format = "PNG"
    bake_img.save()
    print("Saved baked shell texture:", bake_path)

    # Clean temporary bake nodes and assign baked shader to shell objects
    for mat, node in bake_nodes:
        mat.node_tree.nodes.remove(node)

    mat_baked = bpy.data.materials.new("mat_room_shell_baked")
    mat_baked.use_nodes = True
    nt = mat_baked.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(bake_path, check_existing=True)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 0.55
    bsdf.inputs["Roughness"].default_value = 0.88

    for o in shell_objs:
        o.data.materials.clear()
        o.data.materials.append(mat_baked)


def render_previews(out_dir: str):
    """Render 3 quick verification views so we can visually inspect the model."""
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.cycles.samples = 32
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"

    cam_data = bpy.data.cameras.new("PreviewCamData")
    cam_data.lens = 30.0
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    materials.link_obj(cam, "Lights")
    scene.camera = cam

    # Hide South wall/door/tapestry only for the South-outside overview camera shot, then restore for bed view & GLB
    south_cutaway = [bpy.data.objects.get(n) for n in ("room_wall_south", "room_base_s", "bed_tapestry", "bed_tapestry_art", "room_door")]
    north_cutaway = [bpy.data.objects.get(n) for n in ("room_wall_north", "room_base_n")]

    def set_cutaway(objs, hidden: bool):
        for o in objs:
            if o is not None:
                o.hide_render = hidden

    views = [
        ("preview_overview.png", (0.85, -6.55, 4.25), (0.0, 0.15, 0.95), 28.0, "south"),
        ("preview_pc_chess.png", (0.85, -1.85, 2.25), (-0.75, 1.45, 0.85), 30.0, "none"),
        ("preview_bed_tapestry.png", (0.45, 1.45, 1.95), (-0.40, -2.65, 1.15), 30.0, "north"),
    ]
    for fname, loc, target, lens, hide_side in views:
        set_cutaway(south_cutaway, hide_side == "south")
        set_cutaway(north_cutaway, hide_side == "north")
        cam.location = Vector(loc)
        cam_data.lens = lens
        aim_at(cam, target)
        scene.render.filepath = os.path.join(out_dir, fname)
        bpy.ops.render.render(write_still=True)
        print("Rendered:", scene.render.filepath)
    set_cutaway(south_cutaway, False)
    set_cutaway(north_cutaway, False)


def count_triangles() -> int:
    total = 0
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            ev = obj.evaluated_get(depsgraph)
            me = ev.to_mesh()
            me.calc_loop_triangles()
            total += len(me.loop_triangles)
            ev.to_mesh_clear()
    return total


def main():
    clear_scene()
    setup_cycles(samples=48)

    tex_dir = os.path.join(SCRIPT_DIR, "generated_textures")
    tapestry_src = r"C:\Users\LENOVO\.gemini\antigravity\brain\4bce1abd-ee95-455a-a2f4-e4d08c03128c\.user_uploaded\media_1797397512353_c5a259e3.jpg"
    tex_paths = textures.generate_all(tex_dir, tapestry_src=tapestry_src)

    shell_objs = build_room_shell(tex_paths)
    zones_pc.build_pc_zone(PROJECT_ROOT, tex_paths)
    zones_chess.build_chess_zone(tex_paths)
    zones_music.build_music_zone(PROJECT_ROOT, tex_paths)
    zones_bed.build_bed_and_dock(tex_paths)
    setup_lighting()

    tris = count_triangles()
    print(f"TOTAL_TRIANGLES: {tris}")

    # Bake room shell lighting into 2048px lightmap
    bake_room_shell(shell_objs, tex_dir)

    # Save .blend file for inspection/future tweaks
    blend_path = os.path.join(SCRIPT_DIR, "dark_room.blend")
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("Saved blend:", blend_path)

    # Render preview shots to conversation scratch directory
    scratch_dir = os.environ.get(
        "PREVIEW_OUT_DIR",
        r"C:\Users\LENOVO\.gemini\antigravity\brain\4bce1abd-ee95-455a-a2f4-e4d08c03128c\scratch",
    )
    render_previews(scratch_dir)

    # Export optimized GLB into public/models/dark_room.glb
    glb_dir = os.path.join(PROJECT_ROOT, "public", "models")
    os.makedirs(glb_dir, exist_ok=True)
    glb_path = os.path.join(glb_dir, "dark_room.glb")

    # Select all non-preview-camera, non-light objects or export visible scene without lights/cameras
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_image_format="JPEG",
        export_image_quality=88,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_yup=True,
        export_apply=True,
        export_cameras=False,
        export_lights=False,
    )
    size_mb = os.path.getsize(glb_path) / (1024 * 1024)
    print(f"EXPORTED_GLB: {glb_path} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
