"""
Zone 1: Back (North) wall PC Setup — desk, dual monitors, PC tower with glass & RGB fans,
gaming chair, RGB keyboard/mouse, headphones, speakers, plant, energy can, hex panels, shelf.
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler
from materials import (
    create_box,
    create_cylinder,
    create_uv_sphere,
    create_empty,
    make_pbr_mat,
    make_emissive_mat,
    make_image_mat,
    planar_uv_bounds,
    link_obj,
    set_smooth,
    box_uv,
)


def _create_hex_panel(name: str, radius: float, thickness: float, location, frame_mat, glow_mat, collection, parent=None):
    """Create one hexagon wall panel with dark core and glowing rim."""
    mesh = bpy.data.meshes.new(name + "_core_mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=6, radius1=radius * 0.88, radius2=radius * 0.88, depth=thickness)
    bm.to_mesh(mesh)
    bm.free()
    core = bpy.data.objects.new(name + "_core", mesh)
    core.location = Vector(location)
    core.rotation_euler = Euler((math.radians(90), 0, math.radians(30)))
    link_obj(core, collection)
    if parent:
        core.parent = parent
    core.data.materials.append(frame_mat)
    box_uv(core)

    # Outer glowing ring
    rmesh = bpy.data.meshes.new(name + "_glow_mesh")
    rbm = bmesh.new()
    outer_verts_f = []
    outer_verts_b = []
    inner_verts_f = []
    inner_verts_b = []
    for i in range(6):
        ang = math.radians(i * 60 + 30)
        ca, sa = math.cos(ang), math.sin(ang)
        outer_verts_f.append(rbm.verts.new((ca * radius, -thickness * 0.45, sa * radius)))
        outer_verts_b.append(rbm.verts.new((ca * radius, thickness * 0.45, sa * radius)))
        inner_verts_f.append(rbm.verts.new((ca * radius * 0.88, -thickness * 0.45, sa * radius * 0.88)))
        inner_verts_b.append(rbm.verts.new((ca * radius * 0.88, thickness * 0.45, sa * radius * 0.88)))
    for i in range(6):
        j = (i + 1) % 6
        rbm.faces.new([outer_verts_f[i], outer_verts_f[j], inner_verts_f[j], inner_verts_f[i]])
        rbm.faces.new([outer_verts_b[j], outer_verts_b[i], inner_verts_b[i], inner_verts_b[j]])
        rbm.faces.new([outer_verts_f[i], outer_verts_b[i], outer_verts_b[j], outer_verts_f[j]])
    bmesh.ops.recalc_face_normals(rbm, faces=rbm.faces)
    rbm.to_mesh(rmesh)
    rbm.free()

    glow = bpy.data.objects.new(name, rmesh)
    glow.location = Vector(location)
    link_obj(glow, collection)
    if parent:
        glow.parent = parent
    glow.data.materials.append(glow_mat)
    box_uv(glow)
    return glow


def _build_rgb_fan(name: str, radius: float, location, rotation, frame_mat, ring_mat, collection, parent):
    """Build a compact PC fan: dark shroud + emissive RGB ring + hub + 5 blades."""
    fan_root = create_empty(name, location=location, rotation=rotation, collection=collection, parent=parent)
    # Outer ring torus-like cylinder
    mesh = bpy.data.meshes.new(name + "_ring_mesh")
    bm = bmesh.new()
    segs = 18
    r_out = radius
    r_in = radius * 0.80
    h = 0.014
    vo_t, vo_b, vi_t, vi_b = [], [], [], []
    for i in range(segs):
        a = (2 * math.pi * i) / segs
        ca, sa = math.cos(a), math.sin(a)
        vo_t.append(bm.verts.new((ca * r_out, sa * r_out, h * 0.5)))
        vo_b.append(bm.verts.new((ca * r_out, sa * r_out, -h * 0.5)))
        vi_t.append(bm.verts.new((ca * r_in, sa * r_in, h * 0.5)))
        vi_b.append(bm.verts.new((ca * r_in, sa * r_in, -h * 0.5)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new([vo_t[i], vo_t[j], vi_t[j], vi_t[i]])
        bm.faces.new([vo_b[j], vo_b[i], vi_b[i], vi_b[j]])
        bm.faces.new([vo_t[i], vo_b[i], vo_b[j], vo_t[j]])
        bm.faces.new([vi_t[j], vi_b[j], vi_b[i], vi_t[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    ring = bpy.data.objects.new(name + "_ring", mesh)
    link_obj(ring, collection)
    ring.parent = fan_root
    ring.data.materials.append(ring_mat)
    set_smooth(ring, True)

    create_cylinder(name + "_hub", radius=radius * 0.28, depth=0.016, vertices=12, mat=frame_mat, collection=collection, parent=fan_root)
    for b in range(5):
        ang = (2 * math.pi * b) / 5.0
        create_box(
            f"{name}_blade_{b}",
            size=(radius * 0.55, radius * 0.22, 0.004),
            location=(math.cos(ang) * radius * 0.48, math.sin(ang) * radius * 0.48, 0.0),
            rotation=(0.35, 0.0, ang),
            mat=frame_mat,
            collection=collection,
            parent=fan_root,
        )
    return fan_root


def build_pc_zone(project_root: str, tex_paths: dict):
    col = "Zone_PC"

    # Shared materials
    mat_desk_wood = make_image_mat("mat_desk_wood", tex_paths["wood_walnut"], roughness=0.42, metallic=0.04)
    mat_matte_black = make_pbr_mat("mat_matte_black", (0.028, 0.032, 0.042, 1.0), roughness=0.52, metallic=0.15)
    mat_dark_metal = make_pbr_mat("mat_dark_metal", (0.045, 0.052, 0.068, 1.0), roughness=0.35, metallic=0.82)
    mat_leather_blk = make_pbr_mat("mat_leather_black", (0.022, 0.024, 0.032, 1.0), roughness=0.58, metallic=0.02)
    mat_cyan_glow = make_emissive_mat("mat_cyan_glow", (0.12, 0.74, 0.88, 1.0), strength=1.55)
    mat_mag_glow = make_emissive_mat("mat_magenta_glow", (0.85, 0.20, 0.68, 1.0), strength=1.45)
    mat_phos_glow = make_emissive_mat("mat_phosphor_glow", (0.64, 0.88, 0.36, 1.0), strength=1.35)
    mat_pc_glass = make_pbr_mat("mat_pc_glass", (0.65, 0.86, 0.98, 1.0), roughness=0.06, metallic=0.12, alpha=0.20)
    mat_plant_pot = make_pbr_mat("mat_plant_pot", (0.14, 0.15, 0.18, 1.0), roughness=0.68)
    mat_plant_leaf = make_pbr_mat("mat_plant_leaf", (0.06, 0.24, 0.11, 1.0), roughness=0.52)

    # 1. DESK (shifted right to X=0.52, Y=2.62 so left back corner fits Cosmo's Charging Dock)
    desk_root = create_empty("desk", location=(0.52, 2.62, 0.0), collection=col)
    create_box("desk_top", size=(2.06, 0.82, 0.038), location=(0.0, 0.0, 0.731), mat=mat_desk_wood, collection=col, bevel=0.006, parent=desk_root)
    # Metal frame & side legs
    for sx in (-0.95, 0.95):
        create_box(f"desk_leg_f_{sx}", size=(0.045, 0.045, 0.712), location=(sx, -0.34, 0.356), mat=mat_dark_metal, collection=col, parent=desk_root)
        create_box(f"desk_leg_b_{sx}", size=(0.045, 0.045, 0.712), location=(sx, 0.34, 0.356), mat=mat_dark_metal, collection=col, parent=desk_root)
        create_box(f"desk_foot_{sx}", size=(0.055, 0.74, 0.025), location=(sx, 0.0, 0.0125), mat=mat_dark_metal, collection=col, parent=desk_root)
    create_box("desk_crossbar", size=(1.90, 0.04, 0.04), location=(0.0, 0.30, 0.24), mat=mat_dark_metal, collection=col, parent=desk_root)
    # Under-desk LED strips (magenta front, cyan back)
    create_box("led_strip_desk", size=(1.92, 0.016, 0.012), location=(0.0, -0.38, 0.708), mat=mat_mag_glow, collection=col, parent=desk_root)
    create_box("led_strip_wall", size=(1.96, 0.018, 0.018), location=(0.0, 0.40, 0.76), mat=mat_cyan_glow, collection=col, parent=desk_root)

    # 2. DESK MAT
    mat_deskmat = make_image_mat("mat_desk_mat", tex_paths["desk_mat"], roughness=0.78)
    dmat = create_box("desk_mat", size=(0.98, 0.44, 0.005), location=(-0.18, -0.11, 0.7525), mat=mat_deskmat, collection=col, bevel=0.002, parent=desk_root)
    planar_uv_bounds(dmat, "Z")

    # 3. DUAL MONITOR STAND + MONITORS
    stand_root = create_empty("monitor_stand", location=(-0.16, 0.32, 0.75), collection=col, parent=desk_root)
    create_box("stand_clamp", size=(0.10, 0.09, 0.025), location=(0.0, 0.0, 0.0125), mat=mat_dark_metal, collection=col, parent=stand_root)
    create_cylinder("stand_pole", radius=0.022, depth=0.38, vertices=16, location=(0.0, 0.0, 0.19), mat=mat_dark_metal, collection=col, parent=stand_root)
    create_box("stand_arm_l", size=(0.30, 0.028, 0.028), location=(-0.14, -0.05, 0.31), rotation=(0.0, 0.0, 0.25), mat=mat_dark_metal, collection=col, parent=stand_root)
    create_box("stand_arm_r", size=(0.36, 0.028, 0.028), location=(0.18, -0.06, 0.31), rotation=(0.0, 0.0, -0.30), mat=mat_dark_metal, collection=col, parent=stand_root)

    # Left main monitor (landscape, 27")
    img_left = os.path.join(project_root, "public", "projects", "cosmo-home.webp")
    mat_scr_l = make_image_mat("mat_screen_left", img_left, roughness=0.22, emissive_strength=0.78)
    mon_l = create_empty("monitor_left", location=(0.10, 2.82, 1.07), rotation=(0.0, 0.0, 0.06), collection=col)
    create_box("monitor_left_frame", size=(0.64, 0.022, 0.37), mat=mat_matte_black, collection=col, bevel=0.004, parent=mon_l)
    scr_l = create_box("monitor_left_screen", size=(0.615, 0.004, 0.345), location=(0.0, -0.011, 0.0), mat=mat_scr_l, collection=col, parent=mon_l)
    planar_uv_bounds(scr_l, "Y")
    create_box("monitor_left_led", size=(0.48, 0.008, 0.014), location=(0.0, 0.014, 0.0), mat=mat_cyan_glow, collection=col, parent=mon_l)

    # Right secondary monitor (angled toward user)
    img_right = os.path.join(project_root, "public", "projects", "reflekt-home.webp")
    mat_scr_r = make_image_mat("mat_screen_right", img_right, roughness=0.22, emissive_strength=0.78)
    mon_r = create_empty("monitor_right", location=(0.72, 2.75, 1.06), rotation=(0.0, 0.0, -0.40), collection=col)
    create_box("monitor_right_frame", size=(0.56, 0.022, 0.33), mat=mat_matte_black, collection=col, bevel=0.004, parent=mon_r)
    scr_r = create_box("monitor_right_screen", size=(0.535, 0.004, 0.305), location=(0.0, -0.011, 0.0), mat=mat_scr_r, collection=col, parent=mon_r)
    planar_uv_bounds(scr_r, "Y")
    create_box("monitor_right_led", size=(0.40, 0.008, 0.014), location=(0.0, 0.014, 0.0), mat=mat_mag_glow, collection=col, parent=mon_r)

    # 4. KEYBOARD & MOUSE
    kb = create_empty("keyboard", location=(0.30, 2.48, 0.758), rotation=(-0.06, 0.0, 0.02), collection=col)
    create_box("keyboard_base", size=(0.35, 0.13, 0.016), mat=mat_matte_black, collection=col, bevel=0.003, parent=kb)
    create_box("keyboard_rgb_plate", size=(0.33, 0.112, 0.004), location=(0.0, 0.0, 0.008), mat=mat_cyan_glow, collection=col, parent=kb)
    for row_i in range(5):
        y_off = -0.042 + row_i * 0.021
        key_mat = mat_matte_black if row_i not in (0, 4) else mat_dark_metal
        create_box(f"keyboard_keys_{row_i}", size=(0.315, 0.015, 0.008), location=(0.0, y_off, 0.013), mat=key_mat, collection=col, parent=kb)

    ms = create_empty("mouse", location=(0.61, 2.49, 0.758), rotation=(0.0, 0.0, -0.10), collection=col)
    create_uv_sphere("mouse_body", radius=0.036, u_segments=14, v_segments=10, scale=(0.82, 1.45, 0.55), location=(0.0, 0.0, 0.014), mat=mat_matte_black, collection=col, parent=ms)
    create_box("mouse_wheel", size=(0.006, 0.014, 0.008), location=(0.0, -0.022, 0.028), mat=mat_mag_glow, collection=col, parent=ms)

    # 5. SPEAKERS, HEADPHONES, PLANT, ENERGY CAN
    for side, sx, rot_z in (("l", -0.06, -0.22), ("r", 0.88, 0.25)):
        spk = create_empty(f"speaker_{side}", location=(sx, 2.80, 0.75), rotation=(0.0, 0.0, rot_z), collection=col)
        create_uv_sphere(f"speaker_{side}_cab", radius=0.055, u_segments=14, v_segments=10, scale=(0.95, 0.92, 1.1), location=(0.0, 0.0, 0.062), mat=mat_matte_black, collection=col, parent=spk)
        create_cylinder(f"speaker_{side}_cone", radius=0.032, depth=0.01, vertices=14, location=(0.0, -0.048, 0.065), rotation=(math.radians(90), 0, 0), mat=mat_cyan_glow, collection=col, parent=spk)

    hp = create_empty("headphones", location=(-0.33, 2.72, 0.75), rotation=(0.0, 0.0, 0.35), collection=col)
    create_cylinder("hp_stand_base", radius=0.055, depth=0.012, vertices=16, location=(0.0, 0.0, 0.006), mat=mat_dark_metal, collection=col, parent=hp)
    create_cylinder("hp_stand_pole", radius=0.008, depth=0.25, vertices=10, location=(0.0, 0.015, 0.13), mat=mat_dark_metal, collection=col, parent=hp)
    create_box("hp_band", size=(0.13, 0.026, 0.014), location=(0.0, 0.0, 0.255), mat=mat_matte_black, collection=col, bevel=0.004, parent=hp)
    for sx in (-0.068, 0.068):
        create_cylinder(f"hp_cup_{sx}", radius=0.042, depth=0.032, vertices=14, location=(sx, 0.0, 0.175), rotation=(0, math.radians(90), 0), mat=mat_matte_black, collection=col, parent=hp)
        create_cylinder(f"hp_ring_{sx}", radius=0.028, depth=0.004, vertices=14, location=(sx + (0.016 if sx > 0 else -0.016), 0.0, 0.175), rotation=(0, math.radians(90), 0), mat=mat_cyan_glow, collection=col, parent=hp)

    plant = create_empty("desk_plant", location=(-0.34, 2.40, 0.75), collection=col)
    create_cylinder("desk_plant_pot", radius=0.048, depth=0.085, vertices=14, location=(0.0, 0.0, 0.0425), mat=mat_plant_pot, collection=col, parent=plant)
    for li in range(7):
        ang = li * (2 * math.pi / 7.0)
        create_uv_sphere(
            f"desk_plant_leaf_{li}",
            radius=0.032,
            u_segments=8,
            v_segments=6,
            scale=(1.4, 0.5, 0.25),
            location=(math.cos(ang) * 0.028, math.sin(ang) * 0.028, 0.095 + (li % 2) * 0.018),
            rotation=(0.3, -0.4, ang),
            mat=mat_plant_leaf,
            collection=col,
            parent=plant,
        )

    can = create_empty("energy_can", location=(0.97, 2.40, 0.75), collection=col)
    create_cylinder("energy_can_body", radius=0.028, depth=0.125, vertices=16, location=(0.0, 0.0, 0.0625), mat=mat_dark_metal, collection=col, parent=can)
    create_cylinder("energy_can_band", radius=0.0286, depth=0.028, vertices=16, location=(0.0, 0.0, 0.072), mat=mat_phos_glow, collection=col, parent=can)

    # 6. PC TOWER (glass side panel facing inward/camera, RGB fans & GPU inside)
    pc = create_empty("pc_tower", location=(1.28, 2.62, 0.75), rotation=(0.0, 0.0, -0.64), collection=col)
    # Bottom, top, right steel panel, back panel, front pillars
    create_box("pc_bottom", size=(0.23, 0.45, 0.022), location=(0.0, 0.0, 0.011), mat=mat_matte_black, collection=col, parent=pc)
    create_box("pc_top", size=(0.23, 0.45, 0.022), location=(0.0, 0.0, 0.449), mat=mat_matte_black, collection=col, parent=pc)
    create_box("pc_right_panel", size=(0.018, 0.45, 0.42), location=(0.106, 0.0, 0.23), mat=mat_matte_black, collection=col, parent=pc)
    create_box("pc_back_panel", size=(0.21, 0.018, 0.42), location=(0.0, 0.216, 0.23), mat=mat_matte_black, collection=col, parent=pc)
    # Front corner posts + tempered glass front & left side
    create_box("pc_pillar_fl", size=(0.022, 0.022, 0.42), location=(-0.104, -0.214, 0.23), mat=mat_dark_metal, collection=col, parent=pc)
    create_box("pc_pillar_fr", size=(0.022, 0.022, 0.42), location=(0.104, -0.214, 0.23), mat=mat_dark_metal, collection=col, parent=pc)
    create_box("pc_glass_side", size=(0.006, 0.41, 0.41), location=(-0.111, 0.0, 0.23), mat=mat_pc_glass, collection=col, parent=pc)
    create_box("pc_glass_front", size=(0.19, 0.006, 0.41), location=(0.0, -0.221, 0.23), mat=mat_pc_glass, collection=col, parent=pc)

    # Internals: motherboard, GPU with RGB bar, AIO cooler, RAM sticks
    create_box("pc_mobo", size=(0.016, 0.26, 0.30), location=(0.072, 0.04, 0.24), mat=mat_dark_metal, collection=col, parent=pc)
    create_box("pc_gpu", size=(0.11, 0.24, 0.042), location=(0.01, -0.01, 0.18), mat=mat_matte_black, collection=col, bevel=0.004, parent=pc)
    create_box("pc_gpu_rgb", size=(0.008, 0.22, 0.010), location=(-0.045, -0.01, 0.18), mat=mat_cyan_glow, collection=col, parent=pc)
    create_cylinder("pc_aio_pump", radius=0.032, depth=0.035, vertices=16, location=(0.048, 0.04, 0.30), rotation=(0, math.radians(90), 0), mat=mat_matte_black, collection=col, parent=pc)
    create_cylinder("pc_aio_ring", radius=0.025, depth=0.005, vertices=16, location=(0.029, 0.04, 0.30), rotation=(0, math.radians(90), 0), mat=mat_mag_glow, collection=col, parent=pc)
    for ri in range(2):
        create_box(f"pc_ram_{ri}", size=(0.022, 0.008, 0.11), location=(0.055, -0.03 - ri * 0.016, 0.30), mat=mat_mag_glow, collection=col, parent=pc)

    # RGB Fans (3 front intake, 1 rear exhaust, 2 top exhaust)
    for fi, fz in enumerate((0.10, 0.225, 0.35)):
        _build_rgb_fan(f"pc_fan_front_{fi}", 0.054, (0.0, -0.195, fz), (math.radians(90), 0, 0), mat_matte_black, mat_cyan_glow if fi != 1 else mat_mag_glow, col, pc)
    _build_rgb_fan("pc_fan_rear", 0.052, (0.0, 0.195, 0.33), (math.radians(90), 0, 0), mat_matte_black, mat_mag_glow, col, pc)
    for ti, ty in enumerate((-0.07, 0.07)):
        _build_rgb_fan(f"pc_fan_top_{ti}", 0.052, (0.0, ty, 0.425), (0, 0, 0), mat_matte_black, mat_cyan_glow, col, pc)

    # 7. GAMING CHAIR (black + cyan/magenta piping, angled toward the room)
    chair = create_empty("gaming_chair", location=(0.30, 1.84, 0.0), rotation=(0.0, 0.0, math.radians(232)), collection=col)
    # 5-star base & casters
    create_cylinder("chair_piston", radius=0.026, depth=0.32, vertices=12, location=(0.0, 0.0, 0.24), mat=mat_dark_metal, collection=col, parent=chair)
    for leg_i in range(5):
        ang = leg_i * (2 * math.pi / 5.0)
        create_box(
            f"chair_star_{leg_i}",
            size=(0.28, 0.035, 0.025),
            location=(math.cos(ang) * 0.14, math.sin(ang) * 0.14, 0.075),
            rotation=(0, 0, ang),
            mat=mat_dark_metal,
            collection=col,
            parent=chair,
        )
        create_cylinder(
            f"chair_wheel_{leg_i}",
            radius=0.028,
            depth=0.024,
            vertices=10,
            location=(math.cos(ang) * 0.26, math.sin(ang) * 0.26, 0.028),
            rotation=(math.radians(90), 0, ang),
            mat=mat_matte_black,
            collection=col,
            parent=chair,
        )
    # Seat cushion + side bolsters + accent strip
    create_box("chair_seat", size=(0.50, 0.48, 0.09), location=(0.0, 0.0, 0.44), mat=mat_leather_blk, collection=col, bevel=0.02, parent=chair)
    for sx in (-0.23, 0.23):
        create_box(f"chair_bolster_{sx}", size=(0.06, 0.44, 0.07), location=(sx, 0.0, 0.47), mat=mat_matte_black, collection=col, bevel=0.015, parent=chair)
        create_box(f"chair_arm_post_{sx}", size=(0.03, 0.04, 0.18), location=(sx * 1.16, 0.02, 0.54), mat=mat_dark_metal, collection=col, parent=chair)
        create_box(f"chair_arm_pad_{sx}", size=(0.075, 0.24, 0.025), location=(sx * 1.16, -0.02, 0.64), mat=mat_matte_black, collection=col, bevel=0.006, parent=chair)
    # High-back contoured backrest + headrest + accent strip
    create_box("chair_back", size=(0.46, 0.09, 0.76), location=(0.0, 0.22, 0.84), rotation=(0.12, 0, 0), mat=mat_leather_blk, collection=col, bevel=0.025, parent=chair)
    create_box("chair_accent_back", size=(0.04, 0.016, 0.58), location=(0.0, 0.172, 0.86), rotation=(0.12, 0, 0), mat=mat_cyan_glow, collection=col, parent=chair)
    create_box("chair_accent_rear", size=(0.036, 0.014, 0.54), location=(0.0, 0.265, 0.86), rotation=(0.12, 0, 0), mat=mat_mag_glow, collection=col, parent=chair)
    for sx in (-0.23, 0.23):
        create_box(f"chair_wing_{sx}", size=(0.06, 0.13, 0.62), location=(sx, 0.18, 0.84), rotation=(0.12, 0, -0.22 if sx > 0 else 0.22), mat=mat_matte_black, collection=col, bevel=0.015, parent=chair)
    create_box("chair_headrest", size=(0.24, 0.07, 0.13), location=(0.0, 0.21, 1.14), rotation=(0.12, 0, 0), mat=mat_matte_black, collection=col, bevel=0.02, parent=chair)
    create_box("chair_lumbar", size=(0.28, 0.065, 0.12), location=(0.0, 0.155, 0.58), rotation=(0.12, 0, 0), mat=mat_matte_black, collection=col, bevel=0.02, parent=chair)

    # 8. NORTH WALL HEX PANELS & FLOATING SHELF
    hex_root = create_empty("wall_hex_panels", location=(0.64, 3.085, 2.08), collection=col)
    hex_offsets = [
        (-0.36, 0.0, 0.0, True),
        (-0.12, 0.0, 0.14, False),
        (-0.12, 0.0, -0.14, True),
        (0.12, 0.0, 0.0, True),
        (0.36, 0.0, 0.14, False),
        (0.36, 0.0, -0.14, True),
        (0.60, 0.0, 0.0, False),
    ]
    for hi, (hx, hy, hz, is_cyan) in enumerate(hex_offsets):
        _create_hex_panel(f"hex_panel_{hi}", 0.125, 0.022, (hx, hy, hz), mat_matte_black, mat_cyan_glow if is_cyan else mat_mag_glow, col, hex_root)

    # Floating shelf on upper North wall above desk left
    shelf = create_empty("wall_shelf_pc", location=(-0.26, 2.97, 1.78), collection=col)
    create_box("wall_shelf_plank", size=(0.68, 0.22, 0.028), mat=mat_desk_wood, collection=col, bevel=0.004, parent=shelf)
    create_cylinder("shelf_pot", radius=0.045, depth=0.08, vertices=12, location=(0.22, 0.0, 0.054), mat=mat_plant_pot, collection=col, parent=shelf)
    for ti in range(5):
        create_uv_sphere(f"shelf_vine_{ti}", radius=0.026, u_segments=8, v_segments=6, scale=(1.2, 0.7, 0.4), location=(0.22 + (ti - 2) * 0.025, -0.06 - ti * 0.012, 0.08 - ti * 0.035), mat=mat_plant_leaf, collection=col, parent=shelf)
    # Small glowing desk figurine / cube on shelf
    create_box("shelf_cube_1", size=(0.065, 0.065, 0.065), location=(-0.18, 0.0, 0.046), rotation=(0, 0, 0.35), mat=mat_matte_black, collection=col, bevel=0.006, parent=shelf)
    create_box("shelf_cube_glow", size=(0.038, 0.038, 0.038), location=(-0.05, 0.0, 0.033), mat=mat_phos_glow, collection=col, parent=shelf)

    # Framed posters on North wall (above Cosmo dock / left of desk)
    for pi, px in enumerate((-0.90, -0.52)):
        mat_p = make_image_mat(f"mat_poster_pc_{pi}", tex_paths["posters"][pi], roughness=0.45)
        pf = create_box(f"poster_pc_{pi}", size=(0.28, 0.018, 0.38), location=(px, 3.09, 1.94), mat=mat_matte_black, collection=col, parent=None)
        art = create_box(f"poster_pc_{pi}_art", size=(0.25, 0.004, 0.35), location=(0.0, -0.010, 0.0), mat=mat_p, collection=col, parent=pf)
        planar_uv_bounds(art, "Y")
