"""
Zone 2: West Wall Chess Corner & Cosmo — chess table, 64-square board with mid-game
London System pieces, Cosmo robot from reference sprites, stools, spotlight, and
West-wall framed comic/anime poster grid.
"""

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


def _create_chess_piece(name: str, ptype: str, location, mat, collection, parent):
    """Create a stylized low-poly 3D chess piece ('p','r','n','b','q','k')."""
    root = create_empty(name, location=location, collection=collection, parent=parent)
    # Shared base plinth
    create_cylinder(name + "_base", radius=0.017, depth=0.008, vertices=12, location=(0, 0, 0.004), mat=mat, collection=collection, parent=root)

    if ptype == "p":
        create_cylinder(name + "_stem", radius=0.010, depth=0.022, vertices=10, location=(0, 0, 0.019), mat=mat, collection=collection, parent=root)
        create_uv_sphere(name + "_top", radius=0.010, u_segments=10, v_segments=8, location=(0, 0, 0.034), mat=mat, collection=collection, parent=root)
    elif ptype == "r":
        create_cylinder(name + "_stem", radius=0.012, depth=0.030, vertices=10, location=(0, 0, 0.023), mat=mat, collection=collection, parent=root)
        create_cylinder(name + "_cap", radius=0.015, depth=0.010, vertices=8, location=(0, 0, 0.041), mat=mat, collection=collection, parent=root)
    elif ptype == "n":
        create_cylinder(name + "_stem", radius=0.012, depth=0.022, vertices=10, location=(0, 0, 0.019), mat=mat, collection=collection, parent=root)
        create_box(name + "_neck", size=(0.018, 0.014, 0.024), location=(0.002, 0, 0.036), rotation=(0, 0.25, 0), mat=mat, collection=collection, bevel=0.003, parent=root)
        create_box(name + "_head", size=(0.022, 0.013, 0.012), location=(0.006, 0, 0.047), rotation=(0, -0.35, 0), mat=mat, collection=collection, bevel=0.003, parent=root)
    elif ptype == "b":
        create_cylinder(name + "_stem", radius=0.011, depth=0.034, vertices=10, location=(0, 0, 0.025), mat=mat, collection=collection, parent=root)
        create_uv_sphere(name + "_miter", radius=0.012, u_segments=10, v_segments=8, scale=(0.9, 0.9, 1.35), location=(0, 0, 0.048), mat=mat, collection=collection, parent=root)
        create_uv_sphere(name + "_pip", radius=0.004, u_segments=8, v_segments=6, location=(0, 0, 0.064), mat=mat, collection=collection, parent=root)
    elif ptype == "q":
        create_cylinder(name + "_stem", radius=0.013, depth=0.042, vertices=12, location=(0, 0, 0.029), mat=mat, collection=collection, parent=root)
        create_cylinder(name + "_collar", radius=0.015, depth=0.007, vertices=12, location=(0, 0, 0.052), mat=mat, collection=collection, parent=root)
        create_uv_sphere(name + "_crown", radius=0.011, u_segments=10, v_segments=8, location=(0, 0, 0.062), mat=mat, collection=collection, parent=root)
        create_uv_sphere(name + "_pip", radius=0.004, u_segments=8, v_segments=6, location=(0, 0, 0.074), mat=mat, collection=collection, parent=root)
    else:  # 'k'
        create_cylinder(name + "_stem", radius=0.014, depth=0.048, vertices=12, location=(0, 0, 0.032), mat=mat, collection=collection, parent=root)
        create_cylinder(name + "_collar", radius=0.016, depth=0.008, vertices=12, location=(0, 0, 0.058), mat=mat, collection=collection, parent=root)
        create_box(name + "_cross_v", size=(0.005, 0.005, 0.018), location=(0, 0, 0.072), mat=mat, collection=collection, parent=root)
        create_box(name + "_cross_h", size=(0.005, 0.014, 0.005), location=(0, 0, 0.074), mat=mat, collection=collection, parent=root)
    return root


def _build_cosmo(location, rotation_z: float, tex_paths: dict, collection: str):
    """Build Cosmo robot with sleek brushed-metal chassis and subtle green LED accents."""
    cosmo = create_empty("cosmo", location=location, rotation=(0.0, 0.0, rotation_z), collection=collection)

    mat_metal = make_pbr_mat("mat_cosmo_metal", (0.32, 0.36, 0.42, 1.0), roughness=0.28, metallic=0.86)
    mat_gunmetal = make_pbr_mat("mat_cosmo_gunmetal", (0.09, 0.11, 0.14, 1.0), roughness=0.34, metallic=0.82)
    mat_visor = make_pbr_mat("mat_cosmo_visor", (0.015, 0.020, 0.024, 1.0), roughness=0.14, metallic=0.25)
    mat_eye_glow = make_emissive_mat("mat_cosmo_eye_glow", (0.48, 0.92, 0.34, 1.0), strength=1.55)
    mat_led_green = make_emissive_mat("mat_cosmo_led_green", (0.44, 0.90, 0.32, 1.0), strength=1.35)
    mat_teal_glow = make_emissive_mat("mat_cosmo_teal_glow", (0.14, 0.72, 0.76, 1.0), strength=1.25)
    mat_cape = make_pbr_mat(
        "mat_cosmo_cape",
        (0.04, 0.15, 0.08, 1.0),
        roughness=0.58,
        metallic=0.12,
        emission=(0.14, 0.42, 0.16, 1.0),
        emission_strength=0.28,
    )
    mat_chest_ld = make_image_mat("mat_cosmo_ld", tex_paths["cosmo_chest"], roughness=0.25, emissive_strength=1.25)

    # Cosmo faces +X locally (so +X is front, -X is back, +/-Y is left/right)
    # Brushed-metal torso + subtle segmented chest seam
    create_uv_sphere("cosmo_torso", radius=0.13, u_segments=20, v_segments=14, scale=(0.88, 1.02, 1.12), location=(0.0, 0.0, 0.20), mat=mat_metal, collection=collection, parent=cosmo)
    # Collar & cape + 3 small green collar status LEDs
    create_cylinder("cosmo_collar", radius=0.11, depth=0.036, vertices=18, location=(0.0, 0.0, 0.305), mat=mat_gunmetal, collection=collection, parent=cosmo)
    for ci, ang_deg in enumerate((-45, 0, 45)):
        ar = math.radians(ang_deg)
        create_uv_sphere(
            f"cosmo_collar_led_{ci}",
            radius=0.008,
            u_segments=8,
            v_segments=6,
            location=(math.cos(ar) * 0.112, math.sin(ar) * 0.112, 0.305),
            mat=mat_led_green,
            collection=collection,
            parent=cosmo,
        )
    create_box("cosmo_cape", size=(0.018, 0.21, 0.23), location=(-0.125, 0.0, 0.19), rotation=(0.0, -0.32, 0.0), mat=mat_cape, collection=collection, bevel=0.008, parent=cosmo)
    # Small green spine core light on back
    create_box("cosmo_back_led", size=(0.010, 0.022, 0.055), location=(-0.112, 0.0, 0.21), mat=mat_led_green, collection=collection, bevel=0.003, parent=cosmo)
    # Chest "LD" glowing plate
    chest = create_box("cosmo_chest_ld", size=(0.018, 0.092, 0.072), location=(0.112, 0.0, 0.215), mat=mat_chest_ld, collection=collection, parent=cosmo)
    planar_uv_bounds(chest, "X")

    # Head (metallic rounded helmet)
    head = create_empty("cosmo_head_group", location=(0.01, 0.0, 0.46), collection=collection, parent=cosmo)
    create_uv_sphere("cosmo_head", radius=0.185, u_segments=24, v_segments=16, scale=(0.94, 1.08, 0.94), mat=mat_metal, collection=collection, parent=head)
    # Small green crown & temple indicator LEDs
    create_box("cosmo_crown_led", size=(0.032, 0.016, 0.008), location=(0.03, 0.0, 0.172), mat=mat_led_green, collection=collection, parent=head)
    # Black visor screen on +X face
    create_uv_sphere("cosmo_visor", radius=0.165, u_segments=20, v_segments=14, scale=(0.45, 0.92, 0.80), location=(0.115, 0.0, -0.008), mat=mat_visor, collection=collection, parent=head)
    # Glowing eyes (softer intensity)
    for ey in (-0.055, 0.055):
        create_box(f"cosmo_eye_{ey}", size=(0.016, 0.036, 0.068), location=(0.185, ey, 0.0), mat=mat_eye_glow, collection=collection, bevel=0.007, parent=head)

    # Headphone earcups + thin green rings + antennae
    for side, sy in (("l", 0.198), ("r", -0.198)):
        create_cylinder(f"cosmo_ear_{side}", radius=0.076, depth=0.044, vertices=18, location=(0.0, sy, -0.005), rotation=(math.radians(90), 0, 0), mat=mat_gunmetal, collection=collection, parent=head)
        create_cylinder(f"cosmo_ear_ring_{side}", radius=0.052, depth=0.008, vertices=18, location=(0.0, sy + (0.022 if sy > 0 else -0.022), -0.005), rotation=(math.radians(90), 0, 0), mat=mat_led_green, collection=collection, parent=head)
        create_box(f"cosmo_antenna_{side}", size=(0.022, 0.016, 0.105), location=(-0.01, sy * 0.96, 0.11), rotation=(0.14 if sy < 0 else -0.14, 0, 0), mat=mat_gunmetal, collection=collection, bevel=0.004, parent=head)
        create_uv_sphere(f"cosmo_antenna_tip_{side}", radius=0.013, u_segments=8, v_segments=6, location=(-0.01, sy * 0.98, 0.162), mat=mat_led_green, collection=collection, parent=head)

    # Metallic arms with small green shoulder & wrist status lights
    for side, sy, rot_y in (("l", 0.145, 0.55), ("r", -0.145, 0.42)):
        create_uv_sphere(f"cosmo_shoulder_{side}", radius=0.042, u_segments=12, v_segments=8, location=(0.02, sy, 0.255), mat=mat_gunmetal, collection=collection, parent=cosmo)
        create_uv_sphere(f"cosmo_shoulder_led_{side}", radius=0.011, u_segments=8, v_segments=6, location=(0.048, sy * 1.16, 0.255), mat=mat_led_green, collection=collection, parent=cosmo)
        create_cylinder(f"cosmo_arm_{side}", radius=0.030, depth=0.13, vertices=12, location=(0.08, sy * 1.05, 0.21), rotation=(0.0, rot_y, -0.18 if sy > 0 else 0.18), mat=mat_metal, collection=collection, parent=cosmo)
        create_box(f"cosmo_wrist_led_{side}", size=(0.014, 0.010, 0.014), location=(0.118, sy * 1.12, 0.192), mat=mat_led_green, collection=collection, parent=cosmo)
        create_uv_sphere(f"cosmo_hand_{side}", radius=0.034, u_segments=10, v_segments=8, location=(0.14, sy * 1.02, 0.18), mat=mat_gunmetal, collection=collection, parent=cosmo)

    # Tucked metallic legs + small green knee dots + subtle hover thruster
    for side, sy in (("l", 0.068), ("r", -0.068)):
        create_cylinder(f"cosmo_leg_{side}", radius=0.036, depth=0.10, vertices=12, location=(0.06, sy, 0.075), rotation=(0.0, math.radians(72), 0.0), mat=mat_gunmetal, collection=collection, parent=cosmo)
        create_uv_sphere(f"cosmo_knee_led_{side}", radius=0.008, u_segments=8, v_segments=6, location=(0.105, sy, 0.082), mat=mat_led_green, collection=collection, parent=cosmo)
    create_cylinder("cosmo_thruster", radius=0.068, depth=0.018, vertices=16, location=(0.0, 0.0, 0.025), mat=mat_teal_glow, collection=collection, parent=cosmo)

    return cosmo


def build_chess_zone(tex_paths: dict):
    col = "Zone_Chess"

    mat_wood = make_image_mat("mat_desk_wood", tex_paths["wood_walnut"], roughness=0.45, metallic=0.04)
    mat_dark_metal = make_pbr_mat("mat_dark_metal", (0.045, 0.052, 0.068, 1.0), roughness=0.35, metallic=0.82)
    mat_matte_black = make_pbr_mat("mat_matte_black", (0.028, 0.032, 0.042, 1.0), roughness=0.52, metallic=0.15)
    mat_teal_glow = make_emissive_mat("mat_teal_glow", (0.14, 0.74, 0.80, 1.0), strength=1.35)

    # 1. CHESS TABLE (West wall centered nicely, X=-1.74, Y=0.15, top Z=0.72)
    table = create_empty("chess_table", location=(-1.74, 0.15, 0.0), collection=col)
    create_box("chess_table_top", size=(0.72, 0.72, 0.036), location=(0, 0, 0.702), mat=mat_wood, collection=col, bevel=0.008, parent=table)
    create_cylinder("chess_table_pedestal", radius=0.048, depth=0.67, vertices=16, location=(0, 0, 0.35), mat=mat_dark_metal, collection=col, parent=table)
    create_cylinder("chess_table_base", radius=0.24, depth=0.025, vertices=20, location=(0, 0, 0.0125), mat=mat_dark_metal, collection=col, parent=table)
    create_cylinder("chess_table_led", radius=0.22, depth=0.010, vertices=20, location=(0, 0, 0.682), mat=mat_teal_glow, collection=col, parent=table)

    # 2. CHESS BOARD + LONDON SYSTEM PIECES
    board_root = create_empty("chess_board", location=(-1.74, 0.15, 0.72), collection=col)
    create_box("chess_board_frame", size=(0.48, 0.48, 0.022), location=(0, 0, 0.011), mat=mat_wood, collection=col, bevel=0.004, parent=board_root)

    mat_sq_light = make_pbr_mat("mat_chess_sq_light", (0.76, 0.74, 0.68, 1.0), roughness=0.38)
    mat_sq_dark = make_pbr_mat("mat_chess_sq_dark", (0.08, 0.11, 0.14, 1.0), roughness=0.38)
    mat_pc_white = make_pbr_mat("mat_chess_white", (0.86, 0.85, 0.80, 1.0), roughness=0.26, metallic=0.05)
    mat_pc_black = make_pbr_mat("mat_chess_black", (0.045, 0.055, 0.072, 1.0), roughness=0.24, metallic=0.18)

    sq_size = 0.052
    start = -3.5 * sq_size
    for r in range(8):
        for c in range(8):
            # Rank 0 (White) at +X, Rank 7 (Black) at -X; File a..h along Y (-Y to +Y)
            sx = (3.5 - r) * sq_size
            sy = start + c * sq_size
            is_light = (r + c) % 2 == 1
            create_box(
                f"chess_sq_{r}_{c}",
                size=(sq_size, sq_size, 0.006),
                location=(sx, sy, 0.023),
                mat=mat_sq_light if is_light else mat_sq_dark,
                collection=col,
                parent=board_root,
            )

    # London System FEN: rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/4P3/PPP2PPP/RN1QKBNR
    fen_rows = "rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/4P3/PPP2PPP/RN1QKBNR".split("/")
    for r_idx, row_str in enumerate(fen_rows):
        # fen_rows[0] is rank 8 (Black back rank -> -X), fen_rows[7] is rank 1 (White -> +X)
        board_rank = 7 - r_idx
        c_idx = 0
        for ch in row_str:
            if ch.isdigit():
                c_idx += int(ch)
            else:
                sx = (3.5 - board_rank) * sq_size
                sy = start + c_idx * sq_size
                is_white = ch.isupper()
                _create_chess_piece(
                    f"chess_piece_{board_rank}_{c_idx}_{ch}",
                    ch.lower(),
                    (sx, sy, 0.026),
                    mat_pc_white if is_white else mat_pc_black,
                    col,
                    board_root,
                )
                c_idx += 1

    # 3. COSMO'S STOOL & PLAYER CHAIR
    stool = create_empty("stool_cosmo", location=(-2.24, 0.15, 0.0), collection=col)
    create_cylinder("stool_cosmo_seat", radius=0.16, depth=0.05, vertices=18, location=(0, 0, 0.45), mat=mat_matte_black, collection=col, parent=stool)
    create_cylinder("stool_cosmo_ring", radius=0.164, depth=0.012, vertices=18, location=(0, 0, 0.43), mat=mat_teal_glow, collection=col, parent=stool)
    create_cylinder("stool_cosmo_leg", radius=0.024, depth=0.42, vertices=12, location=(0, 0, 0.21), mat=mat_dark_metal, collection=col, parent=stool)
    create_cylinder("stool_cosmo_base", radius=0.15, depth=0.02, vertices=16, location=(0, 0, 0.01), mat=mat_dark_metal, collection=col, parent=stool)

    pchair = create_empty("chair_player", location=(-1.20, -0.05, 0.0), rotation=(0.0, 0.0, math.radians(-22)), collection=col)
    create_cylinder("pchair_seat", radius=0.18, depth=0.055, vertices=18, location=(0, 0, 0.44), mat=mat_matte_black, collection=col, parent=pchair)
    create_cylinder("pchair_leg", radius=0.024, depth=0.41, vertices=12, location=(0, 0, 0.21), mat=mat_dark_metal, collection=col, parent=pchair)
    create_cylinder("pchair_base", radius=0.16, depth=0.02, vertices=16, location=(0, 0, 0.01), mat=mat_dark_metal, collection=col, parent=pchair)

    # 4. COSMO ROBOT (seated on stool_cosmo, angled slightly toward camera)
    _build_cosmo((-2.24, 0.15, 0.48), math.radians(-16), tex_paths, col)

    # 5. CHESS SPOTLIGHT (mounted on West wall X=-2.56 above chess corner)
    spot = create_empty("chess_spotlight", location=(-2.56, 0.15, 2.24), collection=col)
    create_box("chess_spot_mount", size=(0.06, 0.08, 0.08), mat=mat_dark_metal, collection=col, parent=spot)
    create_box("chess_spot_arm", size=(0.24, 0.022, 0.022), location=(0.12, 0, 0), mat=mat_dark_metal, collection=col, parent=spot)
    create_cylinder("chess_spot_can", radius=0.048, depth=0.12, vertices=14, location=(0.26, 0, -0.04), rotation=(0, math.radians(-38), 0), mat=mat_matte_black, collection=col, parent=spot)
    create_cylinder("chess_spot_lens", radius=0.040, depth=0.01, vertices=14, location=(0.295, 0, -0.085), rotation=(0, math.radians(-38), 0), mat=mat_teal_glow, collection=col, parent=spot)

    # 6. WEST WALL FRAMED POSTER GRID (centered above chess corner)
    poster_coords = [
        (-0.40, 1.98), (0.15, 1.98), (0.70, 1.98),
        (-0.40, 1.50), (0.15, 1.50), (0.70, 1.50),
    ]
    for idx, (py, pz) in enumerate(poster_coords):
        tex = tex_paths["posters"][idx % len(tex_paths["posters"])]
        mat_p = make_image_mat(f"mat_poster_west_{idx}", tex, roughness=0.45)
        pf = create_box(f"poster_west_{idx}", size=(0.018, 0.30, 0.40), location=(-2.59, py, pz), mat=mat_matte_black, collection=col)
        art = create_box(f"poster_west_{idx}_art", size=(0.004, 0.27, 0.37), location=(0.010, 0, 0), mat=mat_p, collection=col, parent=pf)
        planar_uv_bounds(art, "X")
