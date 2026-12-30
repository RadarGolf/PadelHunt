"""Builds a club's coin in Blender from the logo's height map, and renders it in each metal.

  python render.py <height.npy> <out prefix> [--metals bronze,silver,gold] [--px 1024] [--samples 96]

Needs only `pip install bpy`: no Blender window and no saved .blend. Same shape, angle and light as the
city and county coins, on a see-through background, so all coins sit alike in the app.
"""
import argparse, math, sys
import numpy as np
import bpy

R_FACE = 0.885      # the struck face, inside the raised rim
R_OUT = 1.0
THICK = 0.17
RIM_UP = 0.045
RELIEF = 0.034      # how far the logo stands up
METALS = {  # colour, roughness
    "bronze": ((0.62, 0.235, 0.085), 0.27),
    "silver": ((0.74, 0.75, 0.77), 0.24),
    "gold": ((0.84, 0.52, 0.11), 0.24),
    "locked": ((0.125, 0.12, 0.117), 0.32),   # not bagged yet: the same coin, unlit
}


def mesh(name, verts, faces, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts)); me.vertices.foreach_set("co", np.asarray(verts, np.float32).ravel())
    f = np.asarray(faces, np.int32)
    me.loops.add(f.size); me.loops.foreach_set("vertex_index", f.ravel())
    me.polygons.add(len(f)); me.polygons.foreach_set("loop_start", np.arange(0, f.size, f.shape[1], dtype=np.int32))
    me.update(calc_edges=True); me.validate()
    me.polygons.foreach_set("use_smooth", np.full(len(f), smooth))
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob


def face(height, mat, n=1500):
    """The struck face as real geometry: the logo, a thin ring, and fine lines fanning out across the flat."""
    c = np.linspace(-1, 1, n)
    x, y = np.meshgrid(c, -c)
    r = np.hypot(x, y)
    s = height.shape[0]
    fx, fy = (x + 1) / 2 * (s - 1), (1 - y) / 2 * (s - 1)
    x0, y0 = np.clip(fx.astype(int), 0, s - 2), np.clip(fy.astype(int), 0, s - 2)
    tx, ty = fx - x0, fy - y0
    h = (height[y0, x0] * (1 - tx) + height[y0, x0 + 1] * tx) * (1 - ty) + (height[y0 + 1, x0] * (1 - tx) + height[y0 + 1, x0 + 1] * tx) * ty
    ring = np.sqrt(np.clip(1 - ((r - 0.925) / 0.017) ** 2, 0, 1)) * 0.6
    z = np.maximum(h, ring) * RELIEF
    flat = np.clip(1 - h * 6, 0, 1) * np.clip(1 - ring * 4, 0, 1)
    keep = r <= 1.0
    idx = -np.ones(n * n, np.int64); idx[keep.ravel()] = np.arange(keep.sum())
    q = np.stack([idx.reshape(n, n)[1:, :-1], idx.reshape(n, n)[1:, 1:], idx.reshape(n, n)[:-1, 1:], idx.reshape(n, n)[:-1, :-1]], -1).reshape(-1, 4)
    q = q[(q >= 0).all(1)]
    ob = mesh("face", np.c_[x[keep] * R_FACE, y[keep] * R_FACE, z[keep]], q, mat)
    for name, v in (("flat", flat), ("low", 1 - np.maximum(h, ring))):
        at = ob.data.attributes.new(name, "FLOAT", "POINT"); at.data.foreach_set("value", v[keep].astype(np.float32))


def rim(mat, seg=2400, reeds=300):
    """Raised rim with small chamfers and a reeded edge, like a pound coin."""
    prof = [(R_FACE - 0.004, -0.02), (R_FACE, 0.0), (R_FACE + 0.012, RIM_UP - 0.006), (R_FACE + 0.02, RIM_UP), (R_OUT - 0.018, RIM_UP), (R_OUT - 0.005, RIM_UP - 0.007),
            (R_OUT, RIM_UP - 0.02), (R_OUT, -THICK + 0.02), (R_OUT - 0.018, -THICK), (0.0, -THICK)]
    a = np.arange(seg) / seg * 2 * math.pi
    reed = 0.5 - 0.5 * np.cos(a * reeds)
    v = []
    for i, (r, z) in enumerate(prof):
        rr = r - (0.008 * reed if i in (6, 7) else 0)
        v.append(np.c_[rr * np.cos(a), rr * np.sin(a), np.full(seg, z)])
    f = []
    j = np.arange(seg); k = (j + 1) % seg
    for i in range(len(prof) - 1):
        f.append(np.c_[i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k, i * seg + k])
    ob = mesh("rim", np.concatenate(v), np.concatenate(f), mat)
    ob.data.set_sharp_from_angle(angle=math.radians(28))


def metal(name, lined):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Metallic"].default_value = 1
    if lined:
        N = nt.nodes.new; L = nt.links.new
        co = N("ShaderNodeTexCoord"); xyz = N("ShaderNodeSeparateXYZ"); L(co.outputs["Object"], xyz.inputs[0])
        def op(kind, a, b_=None):
            n = N("ShaderNodeMath"); n.operation = kind
            for i, v in enumerate((a, b_)):
                if v is None: continue
                if isinstance(v, (int, float)): n.inputs[i].default_value = v
                else: L(v, n.inputs[i])
            return n.outputs[0]
        wave = op("SINE", op("MULTIPLY", op("ARCTAN2", xyz.outputs[1], xyz.outputs[0]), 420))
        rad = op("SQRT", op("ADD", op("MULTIPLY", xyz.outputs[0], xyz.outputs[0]), op("MULTIPLY", xyz.outputs[1], xyz.outputs[1])))
        fade = op("MINIMUM", op("MULTIPLY", op("MAXIMUM", op("SUBTRACT", rad, 0.12), 0), 2.2), 1)
        at = N("ShaderNodeAttribute"); at.attribute_name = "flat"
        bump = N("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.3; bump.inputs["Distance"].default_value = 0.004
        L(op("MULTIPLY", op("MULTIPLY", wave, fade), at.outputs["Fac"]), bump.inputs["Height"]); L(bump.outputs[0], b.inputs["Normal"])
        # The higher the metal, the brighter its polish, so the logo reads at the size of a thumbnail.
        low = N("ShaderNodeAttribute"); low.attribute_name = "low"
        rough = op("ADD", op("MULTIPLY", low.outputs["Fac"], 0.16), 0.19)
        rough = op("ADD", rough, op("MULTIPLY", op("MULTIPLY", op("SUBTRACT", 1, fade), at.outputs["Fac"]), 0.22))   # no hot spot in the middle, where the lines stop
        tone = N("ShaderNodeMix"); tone.data_type = "RGBA"; tone.name = "tone"; L(low.outputs["Fac"], tone.inputs["Factor"]); L(tone.outputs[2], b.inputs["Base Color"]); L(rough, b.inputs["Roughness"])
    return m, b


def light(name, loc, size, power, colour=(1, 1, 1), to=(0, 0, 0)):
    from mathutils import Vector
    d = bpy.data.lights.new(name, "AREA"); d.shape = "RECTANGLE"; d.size, d.size_y = size; d.energy = power; d.color = colour
    o = bpy.data.objects.new(name, d); o.location = loc
    o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)


def main():
    p = argparse.ArgumentParser(); p.add_argument("height"); p.add_argument("out"); p.add_argument("--metals", default="bronze,silver,gold")
    p.add_argument("--px", type=int, default=1024); p.add_argument("--samples", type=int, default=96)
    a = p.parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mf, bf = metal("face", True); mr, br = metal("rim", False)
    face(np.load(a.height), mf); rim(mr)
    root = bpy.data.objects.new("coin", None); sc.collection.objects.link(root)
    for n in ("face", "rim"): bpy.data.objects[n].parent = root
    root.rotation_euler = (math.radians(90), 0, math.radians(20))
    cam = bpy.data.cameras.new("cam"); cam.lens = 100; cam.clip_end = 100
    co = bpy.data.objects.new("cam", cam); co.location = (0, -6.53, 0); co.rotation_euler = (math.radians(90), 0, 0)
    cam.shift_x, cam.shift_y = CAM_SHIFT
    sc.collection.objects.link(co); sc.camera = co
    LIGHTS()
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (0.05, 0.05, 0.05, 1); bg.inputs[1].default_value = 1
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = a.samples; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6; sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = a.px; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - High Contrast"
    for name in a.metals.split(","):
        col, ro = METALS[name]
        tone = mf.node_tree.nodes["tone"].inputs
        tone[6].default_value = (*col, 1); tone[7].default_value = (*(c * 0.78 for c in col), 1)
        br.inputs["Base Color"].default_value = (*(c * 0.42 for c in col), 1)   # a deeper rim frames the logo
        br.inputs["Roughness"].default_value = ro
        sc.render.filepath = f"{a.out}-{name}.png"
        bpy.ops.render.render(write_still=True)


CAM_SHIFT = (-0.0098, 0.0)   # lines the coin up with the city and county coins, to the pixel


def LIGHTS():
    # The face looks right of the camera, so what it mirrors is the big soft light over there.
    light("mirror", (2.7, -4.6, 0.9), (1.5, 1.7), 34, (1, 0.97, 0.93))
    light("mirror wide", (5.0, -6.2, 0.6), (6, 6), 88)
    light("key", (-1.8, -4.0, 3.4), (2.6, 1.2), 200)
    light("strip", (-3.2, -0.6, 2.0), (0.5, 3), 120)
    light("warm", (-3.4, 0.5, -0.8), (1.6, 2.6), 520, (1, 0.55, 0.3))
    light("warm2", (3.0, 0.8, -1.2), (1.2, 2.0), 90, (1, 0.5, 0.22))


if __name__ == "__main__":
    main()
