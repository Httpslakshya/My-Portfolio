"""
Zone 4 & Dock: Cozy Bed (headrest flush against South entrance wall) + Nightstand +
Celestial Sun/Moon Painting on the bed wall + Entrance Door on South wall +
Cosmo's Charging Dock in the back-left area beside the computer desk.
"""

import math
import bpy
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
)


def build_bed_and_dock(tex_paths: dict):
    col = "Zone_Bed_Dock"

    mat_wood = make_image_mat("mat_desk_wood", tex_paths["wood_walnut"], roughness=0.45, metallic=0.04)
    mat_dark_metal = make_pbr_mat("mat_dark_metal", (0.045, 0.052, 0.068, 1.0), roughness=0.35, metallic=0.82)
    mat_matte_black = make_pbr_mat("mat_matte_black", (0.028, 0.032, 0.042, 1.0), roughness=0.52, metallic=0.15)
    mat_brass = make_pbr_mat("mat_brass", (0.86, 0.65, 0.24, 1.0), roughness=0.24, metallic=0.92)
    mat_mattress = make_pbr_mat("mat_bed_mattress", (0.72, 0.74, 0.78, 1.0), roughness=0.88)
    mat_duvet = make_pbr_mat("mat_bed_duvet", (0.055, 0.070, 0.105, 1.0), roughness=0.90)
    mat_throw = make_pbr_mat("mat_bed_throw", (0.34, 0.14, 0.10, 1.0), roughness=0.88)
    mat_pillow = make_pbr_mat("mat_bed_pillow", (0.20, 0.24, 0.30, 1.0), roughness=0.85)
    mat_warm_glow = make_emissive_mat("mat_bed_warm_glow", (0.95, 0.62, 0.28, 1.0), strength=1.35)
    mat_dock_green = make_emissive_mat("mat_dock_green", (0.56, 0.94, 0.34, 1.0), strength=1.55)
    mat_dock_cyan = make_emissive_mat("mat_dock_cyan", (0.20, 0.78, 0.85, 1.0), strength=1.2)
    mat_door_panel = make_pbr_mat("mat_door_panel", (0.032, 0.038, 0.054, 1.0), roughness=0.55, metallic=0.08)

    # 1. PLATFORM BED ON SOUTH WALL (opposite PC desk; headrest flush against South wall Y=-3.10)
    # Bed spans X in [-1.26, +0.16] (center X=-0.55), Y in [-3.10, -1.12] (center Y=-2.11)
    bed = create_empty("bed", location=(-0.55, -2.11, 0.0), collection=col)
    create_box("bed_platform", size=(1.42, 1.98, 0.09), location=(0.0, 0.0, 0.18), mat=mat_wood, collection=col, bevel=0.01, parent=bed)
    for lx in (-0.61, 0.61):
        for ly in (-0.88, 0.88):
            create_cylinder(f"bed_leg_{lx}_{ly}", radius=0.026, depth=0.14, vertices=12, location=(lx, ly, 0.07), mat=mat_dark_metal, collection=col, parent=bed)
    create_box("bed_underglow", size=(1.16, 1.60, 0.012), location=(0.0, 0.05, 0.13), mat=mat_warm_glow, collection=col, parent=bed)

    # Headrest placed flush against South wall inner face (local Y=-0.95 -> world Y=-3.06)
    create_box("bed_headboard_wood", size=(1.46, 0.08, 0.98), location=(0.0, -0.95, 0.50), mat=mat_wood, collection=col, bevel=0.012, parent=bed)
    create_box("bed_headboard_pad", size=(1.34, 0.04, 0.64), location=(0.0, -0.90, 0.62), mat=mat_duvet, collection=col, bevel=0.015, parent=bed)

    # Mattress, folded duvet, accent throw, and two plump pillows against headrest
    create_box("bed_mattress", size=(1.34, 1.86, 0.22), location=(0.0, 0.03, 0.335), mat=mat_mattress, collection=col, bevel=0.035, parent=bed)
    create_box("bed_duvet", size=(1.37, 1.36, 0.08), location=(0.0, 0.28, 0.43), mat=mat_duvet, collection=col, bevel=0.03, parent=bed)
    create_box("bed_throw", size=(1.39, 0.48, 0.03), location=(0.0, 0.66, 0.468), mat=mat_throw, collection=col, bevel=0.012, parent=bed)
    for px in (-0.33, 0.33):
        create_box(f"bed_pillow_{px}", size=(0.54, 0.34, 0.11), location=(px, -0.65, 0.485), rotation=(-0.16, 0.0, 0.0), mat=mat_pillow, collection=col, bevel=0.04, parent=bed)

    # 2. BEDSIDE NIGHTSTAND & WARM ORB LAMP (left of bed against South wall, X=-1.58, Y=-2.84)
    ns = create_empty("nightstand", location=(-1.58, -2.84, 0.0), collection=col)
    create_box("ns_body", size=(0.44, 0.44, 0.34), location=(0, 0, 0.36), mat=mat_wood, collection=col, bevel=0.008, parent=ns)
    for lx in (-0.18, 0.18):
        for ly in (-0.18, 0.18):
            create_cylinder(f"ns_leg_{lx}_{ly}", radius=0.016, depth=0.19, vertices=10, location=(lx, ly, 0.095), mat=mat_dark_metal, collection=col, parent=ns)
    create_cylinder("ns_lamp_base", radius=0.065, depth=0.025, vertices=16, location=(0.0, 0.0, 0.542), mat=mat_dark_metal, collection=col, parent=ns)
    create_uv_sphere("ns_lamp_orb", radius=0.075, u_segments=16, v_segments=12, location=(0.0, 0.0, 0.625), mat=mat_warm_glow, collection=col, parent=ns)

    # 3. CELESTIAL SUN/MOON PAINTING ON THE SOUTH BED WALL (directly above bed headrest, facing North +Y)
    mat_tapestry = make_image_mat("mat_bed_tapestry", tex_paths["bed_tapestry"], roughness=0.68, emissive_strength=0.18)
    tap_frame = create_box("bed_tapestry", size=(1.48, 0.024, 1.02), location=(-0.55, -3.08, 1.72), rotation=(0.0, 0.0, math.pi), mat=mat_matte_black, collection=col, bevel=0.005)
    tap_art = create_box("bed_tapestry_art", size=(1.40, 0.006, 0.94), location=(0.0, -0.012, 0.0), mat=mat_tapestry, collection=col, parent=tap_frame)
    planar_uv_bounds(tap_art, "Y")

    # 4. ENTRANCE DOOR ON THE SOUTH WALL (to the right of the bed, X=+1.35, Y=-3.08)
    door = create_empty("room_door", location=(1.35, -3.08, 0.0), collection=col)
    create_box("door_frame_l", size=(0.07, 0.06, 2.22), location=(-0.50, 0.0, 1.11), mat=mat_matte_black, collection=col, parent=door)
    create_box("door_frame_r", size=(0.07, 0.06, 2.22), location=(0.50, 0.0, 1.11), mat=mat_matte_black, collection=col, parent=door)
    create_box("door_frame_top", size=(1.07, 0.06, 0.07), location=(0.0, 0.0, 2.22), mat=mat_matte_black, collection=col, parent=door)
    create_box("door_leaf", size=(0.93, 0.036, 2.18), location=(0.0, 0.0, 1.09), mat=mat_door_panel, collection=col, bevel=0.004, parent=door)
    create_box("door_handle", size=(0.12, 0.04, 0.022), location=(-0.34, 0.032, 1.02), mat=mat_brass, collection=col, bevel=0.004, parent=door)

    # 5. COSMO'S CHARGING DOCK (Left blank area near computer desk: X=-1.68, Y=2.48)
    dock = create_empty("cosmo_dock", location=(-1.68, 2.48, 0.0), rotation=(0.0, 0.0, math.radians(-28)), collection=col)
    create_cylinder("cosmo_dock_base", radius=0.33, depth=0.036, vertices=28, location=(0, 0, 0.018), mat=mat_dark_metal, collection=col, parent=dock)
    create_cylinder("cosmo_dock_ring", radius=0.31, depth=0.012, vertices=28, location=(0, 0, 0.038), mat=mat_dock_green, collection=col, parent=dock)
    create_cylinder("cosmo_dock_pad", radius=0.23, depth=0.014, vertices=24, location=(0, 0, 0.042), mat=mat_matte_black, collection=col, parent=dock)
    create_cylinder("cosmo_dock_core", radius=0.10, depth=0.016, vertices=20, location=(0, 0, 0.046), mat=mat_dock_cyan, collection=col, parent=dock)

    create_box("cosmo_dock_pylon", size=(0.24, 0.09, 0.56), location=(0.0, 0.28, 0.30), mat=mat_dark_metal, collection=col, bevel=0.014, parent=dock)
    create_box("cosmo_dock_face", size=(0.18, 0.014, 0.44), location=(0.0, 0.232, 0.31), mat=mat_matte_black, collection=col, parent=dock)
    for bi in range(4):
        create_box(
            f"cosmo_dock_bar_{bi}",
            size=(0.12, 0.010, 0.032),
            location=(0.0, 0.224, 0.18 + bi * 0.075),
            mat=mat_dock_green,
            collection=col,
            bevel=0.002,
            parent=dock,
        )
    create_cylinder("cosmo_dock_cap_led", radius=0.028, depth=0.012, vertices=16, location=(0.0, 0.28, 0.585), mat=mat_dock_green, collection=col, parent=dock)
