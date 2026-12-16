"""
Zone 3: East Wall Music Corner — tall vinyl record shelf with album covers & varied
spines, ornate wooden cabinet, antique brass-horn gramophone (from reference), and
warm amber floor lamp.
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix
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


def _create_fluted_horn(name: str, mat, collection: str, parent):
    """Build a scalloped 10-petal antique morning-glory brass gramophone horn."""
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm = bmesh.new()

    # Horn spine curve in local gramophone space (+X is right, -Y is front toward camera)
    # Starts at rear elbow (0.0, 0.14, 0.19) and sweeps up and forward-left toward (-0.06, -0.02, 0.44)
    rings = 18
    segs = 30
    thickness = 0.004

    def spine_point(t: float):
        # Smooth antique swan-neck horn curve rising from rear elbow and flaring forward
        x = -0.015 * t
        y = 0.145 - 0.19 * (t ** 1.1)
        z = 0.16 + 0.32 * math.sin(t * math.pi * 0.55)
        return Vector((x, y, z))

    outer_rings = []
    inner_rings = []
    for ri in range(rings):
        t = ri / (rings - 1)
        p = spine_point(t)
        p_next = spine_point(min(1.0, t + 0.02)) if t < 0.98 else p
        p_prev = spine_point(max(0.0, t - 0.02)) if t > 0.02 else p
        tangent = (p_next - p_prev).normalized()
        # Keep frame twist-free by crossing with world X
        side_ref = Vector((1, 0, 0))
        norm = side_ref.cross(tangent).normalized()
        binorm = tangent.cross(norm).normalized()

        base_r = 0.016 + 0.185 * (t ** 2.25)
        flute_amp = 0.055 * (t ** 1.7)

        o_ring = []
        i_ring = []
        for si in range(segs):
            ang = (2.0 * math.pi * si) / segs
            # 10 scalloped petals around the bell
            petal = 1.0 + flute_amp * math.cos(10.0 * ang)
            r_out = base_r * petal
            r_in = max(0.011, r_out - thickness * (1.0 + 0.6 * t))
            radial = binorm * math.cos(ang) + norm * math.sin(ang)
            o_ring.append(bm.verts.new(p + radial * r_out))
            i_ring.append(bm.verts.new(p + radial * r_in))
        outer_rings.append(o_ring)
        inner_rings.append(i_ring)

    for ri in range(rings - 1):
        for si in range(segs):
            sj = (si + 1) % segs
            # Outer wall
            bm.faces.new([outer_rings[ri][si], outer_rings[ri][sj], outer_rings[ri + 1][sj], outer_rings[ri + 1][si]])
            # Inner wall (reversed winding)
            bm.faces.new([inner_rings[ri][sj], inner_rings[ri][si], inner_rings[ri + 1][si], inner_rings[ri + 1][sj]])

    # Bell rim & throat cap
    for si in range(segs):
        sj = (si + 1) % segs
        bm.faces.new([outer_rings[-1][si], outer_rings[-1][sj], inner_rings[-1][sj], inner_rings[-1][si]])
        bm.faces.new([inner_rings[0][si], inner_rings[0][sj], outer_rings[0][sj], outer_rings[0][si]])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, collection)
    obj.parent = parent
    obj.data.materials.append(mat)
    box_uv(obj)
    set_smooth(obj, True)
    return obj


def build_music_zone(project_root: str, tex_paths: dict):
    col = "Zone_Music"

    mat_wood = make_image_mat("mat_desk_wood", tex_paths["wood_walnut"], roughness=0.42, metallic=0.04)
    mat_mahogany = make_image_mat(
        "mat_mahogany",
        tex_paths["wood_walnut"],
        roughness=0.34,
        metallic=0.05,
        tint=(0.85, 0.52, 0.36, 1.0),
    )
    mat_dark_metal = make_pbr_mat("mat_dark_metal", (0.045, 0.052, 0.068, 1.0), roughness=0.35, metallic=0.82)
    mat_matte_black = make_pbr_mat("mat_matte_black", (0.028, 0.032, 0.042, 1.0), roughness=0.52, metallic=0.15)
    mat_brass = make_pbr_mat("mat_brass", (0.86, 0.65, 0.24, 1.0), roughness=0.24, metallic=0.92)
    mat_amber_glow = make_emissive_mat("mat_amber_glow", (0.95, 0.56, 0.22, 1.0), strength=1.5)
    mat_amber_shade = make_pbr_mat(
        "mat_amber_shade",
        (0.82, 0.48, 0.20, 1.0),
        roughness=0.58,
        emission=(0.95, 0.54, 0.20, 1.0),
        emission_strength=0.95,
    )

    # 1. TALL RECORD SHELF (East wall, X=2.28, Y=1.08, facing West -X)
    shelf = create_empty("record_shelf", location=(2.28, 1.08, 0.0), collection=col)
    # Side uprights, back panel, top & bottom, and 4 cubby shelves
    for sy in (-0.44, 0.44):
        create_box(f"rshelf_side_{sy}", size=(0.38, 0.028, 1.88), location=(0, sy, 0.94), mat=mat_wood, collection=col, bevel=0.004, parent=shelf)
    create_box("rshelf_back", size=(0.018, 0.88, 1.88), location=(0.185, 0, 0.94), mat=mat_matte_black, collection=col, parent=shelf)
    create_box("rshelf_mid_v", size=(0.36, 0.022, 1.76), location=(0, 0, 0.96), mat=mat_wood, collection=col, parent=shelf)
    for ti, sz in enumerate((0.08, 0.50, 0.92, 1.34, 1.86)):
        create_box(f"rshelf_tier_{ti}", size=(0.38, 0.88, 0.026), location=(0, 0, sz), mat=mat_wood, collection=col, bevel=0.003, parent=shelf)

    # Actual playlist album covers (10 named hero records) + filler sleeves
    playlist_files = [
        "bayaan.jpeg",
        "yours-truly.jpeg",
        "gnx.jpeg",
        "lunch-break.jpeg",
        "karan-aujla.jpeg",
        "naam-sujal.jpeg",
        "mamafication.jpeg",
        "monopoly-moves.jpeg",
        "chaar-diwaari.jpeg",
        "kshama.jpeg",
    ]
    spine_colors = [
        (0.75, 0.22, 0.18, 1.0),
        (0.18, 0.55, 0.72, 1.0),
        (0.82, 0.64, 0.22, 1.0),
        (0.52, 0.24, 0.72, 1.0),
        (0.22, 0.65, 0.45, 1.0),
        (0.84, 0.42, 0.16, 1.0),
        (0.28, 0.36, 0.78, 1.0),
        (0.68, 0.20, 0.44, 1.0),
        (0.78, 0.78, 0.74, 1.0),
        (0.20, 0.62, 0.74, 1.0),
    ]

    # Place 5 hero records in middle-left cubby (Z=0.933, Y in [-0.38..-0.05])
    # and 5 hero records in middle-right cubby (Z=0.933, Y in [0.05..0.38])
    for idx, fname in enumerate(playlist_files):
        img_path = os.path.join(project_root, "public", "playlist", fname)
        mat_cover = make_image_mat(f"mat_vinyl_{idx}", img_path, roughness=0.45)
        cubby = idx // 5  # 0 or 1
        slot = idx % 5
        ry = (-0.36 + slot * 0.042) if cubby == 0 else (0.08 + slot * 0.042)
        rz = 1.105
        # Upright sleeve with real album art on its flat Y faces (pulls out along -X on hover!)
        rec = create_box(
            f"vinyl_record_{idx}",
            size=(0.31, 0.015, 0.31),
            location=(0.01, ry, rz),
            mat=mat_cover,
            collection=col,
            parent=shelf,
        )
        planar_uv_bounds(rec, "Y")

    # Add 2 featured front-facing leaning display sleeves in the upper cubby (Z=1.353)
    for di, (fname, dy) in enumerate((("bayaan.jpeg", -0.22), ("gnx.jpeg", 0.22))):
        img_path = os.path.join(project_root, "public", "playlist", fname)
        mat_disp = make_image_mat(f"mat_vinyl_disp_{di}", img_path, roughness=0.40)
        disp = create_box(
            f"vinyl_display_{di}",
            size=(0.012, 0.28, 0.28),
            location=(0.04, dy, 1.495),
            rotation=(0, -0.14, 0),
            mat=mat_disp,
            collection=col,
            parent=shelf,
        )
        planar_uv_bounds(disp, "X")

    # Filler records on lower shelf (Z=0.513) & spare slots for visual density
    for fi in range(18):
        col_rgb = spine_colors[fi % len(spine_colors)]
        mat_sp = make_pbr_mat(f"mat_spine_{fi % len(spine_colors)}", col_rgb, roughness=0.60)
        cub = 0 if fi < 9 else 1
        pos_i = fi % 9
        fy = (-0.37 + pos_i * 0.032) if cub == 0 else (0.07 + pos_i * 0.032)
        tilt = 0.08 if pos_i == 8 else 0.0
        create_box(
            f"vinyl_filler_{fi}",
            size=(0.30, 0.013, 0.30),
            location=(0.02, fy, 0.675),
            rotation=(tilt, 0, 0),
            mat=mat_sp,
            collection=col,
            parent=shelf,
        )

    # Small warm LED strip tucked inside top cubby of record shelf
    create_box("record_shelf_led", size=(0.014, 0.80, 0.012), location=(-0.15, 0.0, 1.32), mat=mat_amber_glow, collection=col, parent=shelf)

    # 2. GRAMOPHONE CABINET (East wall, X=2.08, Y=-0.35, top Z=0.78)
    cab = create_empty("gramophone_cabinet", location=(2.08, -0.35, 0.0), rotation=(0, 0, math.radians(-10)), collection=col)
    create_box("gram_cab_top", size=(0.56, 0.56, 0.036), location=(0, 0, 0.762), mat=mat_mahogany, collection=col, bevel=0.008, parent=cab)
    create_box("gram_cab_body", size=(0.48, 0.48, 0.24), location=(0, 0, 0.625), mat=mat_mahogany, collection=col, bevel=0.004, parent=cab)
    create_box("gram_cab_drawer", size=(0.016, 0.36, 0.14), location=(-0.242, 0, 0.625), mat=mat_wood, collection=col, bevel=0.003, parent=cab)
    create_uv_sphere("gram_cab_knob", radius=0.014, u_segments=10, v_segments=8, location=(-0.256, 0, 0.625), mat=mat_brass, collection=col, parent=cab)
    create_box("gram_cab_shelf", size=(0.48, 0.48, 0.024), location=(0, 0, 0.18), mat=mat_mahogany, collection=col, bevel=0.003, parent=cab)
    for lx in (-0.21, 0.21):
        for ly in (-0.21, 0.21):
            create_cylinder(f"gram_cab_leg_{lx}_{ly}", radius=0.024, depth=0.74, vertices=12, location=(lx, ly, 0.37), mat=mat_mahogany, collection=col, parent=cab)

    # 3. ANTIQUE GRAMOPHONE (on cabinet, rotated toward room/camera: local -Y faces camera/room)
    gram = create_empty("gramophone", location=(2.08, -0.35, 0.78), rotation=(0, 0, math.radians(-38)), collection=col)
    # Stepped wooden plinth base + turned corner columns + front brass badge
    create_box("gram_base_step1", size=(0.38, 0.38, 0.026), location=(0, 0, 0.013), mat=mat_mahogany, collection=col, bevel=0.005, parent=gram)
    create_box("gram_base_step2", size=(0.34, 0.34, 0.022), location=(0, 0, 0.036), mat=mat_mahogany, collection=col, bevel=0.004, parent=gram)
    create_box("gram_base_box", size=(0.30, 0.30, 0.115), location=(0, 0, 0.104), mat=mat_mahogany, collection=col, bevel=0.004, parent=gram)
    create_box("gram_base_top", size=(0.34, 0.34, 0.022), location=(0, 0, 0.172), mat=mat_mahogany, collection=col, bevel=0.005, parent=gram)
    for cx in (-0.145, 0.145):
        for cy in (-0.145, 0.145):
            create_cylinder(f"gram_col_{cx}_{cy}", radius=0.016, depth=0.115, vertices=12, location=(cx, cy, 0.104), mat=mat_mahogany, collection=col, parent=gram)
    # Front brass emblem badge (oval plaque on -Y face)
    badge = create_cylinder("gram_badge", radius=0.028, depth=0.008, vertices=16, location=(0, -0.152, 0.104), rotation=(math.radians(90), 0, 0), mat=mat_brass, collection=col, parent=gram)
    badge.scale = Vector((1.45, 0.85, 1.0))
    # Side hand-crank on +X
    create_cylinder("gram_crank_axle", radius=0.006, depth=0.06, vertices=10, location=(0.17, 0.0, 0.11), rotation=(0, math.radians(90), 0), mat=mat_dark_metal, collection=col, parent=gram)
    create_box("gram_crank_arm", size=(0.008, 0.012, 0.065), location=(0.20, 0.0, 0.08), mat=mat_dark_metal, collection=col, parent=gram)
    create_cylinder("gram_crank_handle", radius=0.010, depth=0.055, vertices=10, location=(0.228, 0.0, 0.05), rotation=(0, math.radians(90), 0), mat=mat_matte_black, collection=col, parent=gram)

    # Spinning platter & vinyl record (gramophone_record)
    create_cylinder("gram_platter", radius=0.142, depth=0.012, vertices=28, location=(0, -0.01, 0.188), mat=mat_brass, collection=col, parent=gram)
    mat_vinyl_disc = make_image_mat("mat_gram_record", tex_paths["gramophone_label"], roughness=0.28, metallic=0.12)
    disc = create_cylinder("gramophone_record", radius=0.136, depth=0.006, vertices=32, location=(0, -0.01, 0.197), mat=mat_vinyl_disc, collection=col, parent=gram)
    planar_uv_bounds(disc, "Z")
    create_cylinder("gram_spindle", radius=0.005, depth=0.022, vertices=10, location=(0, -0.01, 0.205), mat=mat_brass, collection=col, parent=gram)

    # Rear horn support bracket + tonearm + soundbox
    create_box("gram_bracket", size=(0.026, 0.024, 0.13), location=(0.0, 0.155, 0.21), rotation=(-0.15, 0, 0), mat=mat_dark_metal, collection=col, parent=gram)
    create_cylinder("gram_tonearm_1", radius=0.010, depth=0.13, vertices=12, location=(0.04, 0.09, 0.23), rotation=(math.radians(90), 0, 0.55), mat=mat_brass, collection=col, parent=gram)
    create_cylinder("gram_soundbox", radius=0.022, depth=0.014, vertices=16, location=(0.068, 0.032, 0.225), rotation=(0, math.radians(90), 0.3), mat=mat_brass, collection=col, parent=gram)
    create_cylinder("gram_needle", radius=0.002, depth=0.025, vertices=8, location=(0.068, 0.032, 0.210), rotation=(0.2, 0, 0), mat=mat_dark_metal, collection=col, parent=gram)

    # Fluted morning-glory brass horn
    _create_fluted_horn("gramophone_horn", mat_brass, col, gram)

    # 4. WARM AMBER FLOOR LAMP (East corner, X=2.24, Y=-1.18)
    lamp = create_empty("amber_lamp", location=(2.24, -1.18, 0.0), collection=col)
    create_cylinder("lamp_base", radius=0.15, depth=0.024, vertices=20, location=(0, 0, 0.012), mat=mat_dark_metal, collection=col, parent=lamp)
    create_cylinder("lamp_pole", radius=0.014, depth=1.32, vertices=12, location=(0, 0, 0.67), mat=mat_brass, collection=col, parent=lamp)
    # Tapered warm amber shade
    smesh = bpy.data.meshes.new("lamp_shade_mesh")
    sbm = bmesh.new()
    bmesh.ops.create_cone(sbm, cap_ends=True, cap_tris=False, segments=20, radius1=0.17, radius2=0.10, depth=0.22)
    sbm.to_mesh(smesh)
    sbm.free()
    shade = bpy.data.objects.new("lamp_shade", smesh)
    shade.location = Vector((0, 0, 1.38))
    link_obj(shade, col)
    shade.parent = lamp
    shade.data.materials.append(mat_amber_shade)
    set_smooth(shade, True)
    create_uv_sphere("lamp_bulb", radius=0.042, u_segments=12, v_segments=8, location=(0, 0, 1.34), mat=mat_amber_glow, collection=col, parent=lamp)
