"""
DroneFuze — survey quadcopter build script.

Run headless:
  blender --background --factory-startup --python blender/build_drone.py -- <out.glb> [preview.png] [width]

Blender axes: +X forward, +Y left, +Z up. Units: metres (diagonal ~0.8 m).
Named nodes consumed by the website:
  Airframe            static multi-material body
  Prop_FL/FR/RL/RR    propellers (origin on motor axis, spin about local Z)
  Gimbal_Yaw          rotates about Z
  Gimbal_Pitch        rotates about Y (child of yaw)
  Anchor_*            empties used to pin UI callouts to the aircraft
"""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT_GLB = os.path.abspath(argv[0]) if argv else os.path.abspath("drone.glb")
OUT_PNG = os.path.abspath(argv[1]) if len(argv) > 1 else None
PNG_W = int(argv[2]) if len(argv) > 2 else 1200

# ----------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def srgb(h):
    h = h.lstrip("#")
    r, g, b = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b), 1)


def material(name, color, rough=0.5, metal=0.0, emit=None, estr=0.0, coat=0.0, coat_r=0.1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_r
    if emit:
        b.inputs["Emission Color"].default_value = srgb(emit)
        b.inputs["Emission Strength"].default_value = estr
    return m


M = {
    "shell": material("Shell_Graphite", "#2F3539", 0.40, 0.0, coat=0.4, coat_r=0.22),
    "deck": material("Deck_Graphite", "#4B5257", 0.62),
    "poly": material("Polymer_Satin", "#1C2023", 0.55),
    "metal": material("Motor_Anodized", "#3A3F45", 0.30, 1.0),
    "alu": material("Aluminium", "#B4B8BB", 0.24, 1.0),
    "glass": material("Lens_Glass", "#030405", 0.03, 0.0, coat=1.0, coat_r=0.02),
    "germ": material("Lens_Thermal", "#2D2636", 0.10, 0.75, coat=1.0, coat_r=0.03),
    "rubber": material("Rubber", "#111213", 0.9),
    "carbon": material("Prop_Carbon", "#16181A", 0.34, 0.0, coat=0.5, coat_r=0.14),
    "signal": material("Signal_Accent", "#C8F53A", 0.35, 0.0, emit="#C8F53A", estr=1.2),
    "led_g": material("LED_Green", "#A6FF4D", 0.2, 0.0, emit="#A6FF4D", estr=8.0),
    "led_r": material("LED_Red", "#FF3B2F", 0.2, 0.0, emit="#FF3B2F", estr=8.0),
    "sensor": material("Sensor_Glass", "#090C0E", 0.05, 0.35, coat=1.0, coat_r=0.02),
    "lidar_core": material("LiDAR_Core", "#C8F53A", 0.25, 0.0, emit="#C8F53A", estr=2.2),
}

root = bpy.data.objects.new("Drone", None)
scene.collection.objects.link(root)
STATIC = []  # objects that get joined into Airframe


def make(name, bm, mat, parent=root, smooth=True, static=True, auto=40):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.parent = parent
    if smooth and auto:
        # Edge-split keeps hard creases crisp after glTF export
        es = o.modifiers.new("split", "EDGE_SPLIT")
        es.split_angle = math.radians(auto)
    if static:
        STATIC.append(o)
    return o


def bevel(o, w=0.002, seg=2, limit=35):
    b = o.modifiers.new("bevel", "BEVEL")
    b.width = w
    b.segments = seg
    b.limit_method = "ANGLE"
    b.angle_limit = math.radians(limit)
    # bevel must run before edge split
    while o.modifiers.find(b.name) > 0:
        bpy.context.view_layer.objects.active = o
        with bpy.context.temp_override(object=o):
            bpy.ops.object.modifier_move_up(modifier=b.name)
    return o


def xf(bm, mat):
    bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)
    return bm


def cyl(r1, r2, depth, segs=24, mat=Matrix()):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth)
    return xf(bm, mat)


def box(sx, sy, sz, mat=Matrix()):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    xf(bm, Matrix.Diagonal((sx, sy, sz, 1)))
    return xf(bm, mat)


def sphere(r, sx=1, sy=1, sz=1, mat=Matrix(), seg=24, rings=12):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    xf(bm, Matrix.Diagonal((sx, sy, sz, 1)))
    return xf(bm, mat)


def T(x, y, z):
    return Matrix.Translation((x, y, z))


def RX(a): return Matrix.Rotation(math.radians(a), 4, "X")
def RY(a): return Matrix.Rotation(math.radians(a), 4, "Y")
def RZ(a): return Matrix.Rotation(math.radians(a), 4, "Z")


# ----------------------------------------------------------------- shell
def section(x, w, zb, zt, n=16, rnd=0.6):
    zc, h = (zb + zt) / 2, (zt - zb) / 2
    e = 2 / (1 + rnd * 2)
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        pts.append(Vector((x, w * math.copysign(abs(c) ** e, c), zc + h * math.copysign(abs(s) ** e, s))))
    return pts


SECS = [
    (0.262, 0.030, -0.006, 0.026),
    (0.240, 0.066, -0.028, 0.044),
    (0.180, 0.090, -0.040, 0.058),
    (0.090, 0.100, -0.045, 0.064),
    (-0.040, 0.099, -0.045, 0.063),
    (-0.150, 0.090, -0.040, 0.056),
    (-0.215, 0.072, -0.030, 0.044),
    (-0.244, 0.042, -0.016, 0.026),
]


def loft(rings_pts, cap=True):
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in ring] for ring in rings_pts]
    n = len(rings[0])
    for r in range(len(rings) - 1):
        for i in range(n):
            bm.faces.new((rings[r][i], rings[r][(i + 1) % n], rings[r + 1][(i + 1) % n], rings[r + 1][i]))
    if cap:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


shell = make("Body_Shell", loft([section(*s) for s in SECS]), M["shell"], auto=0)
# Two-tone hull: satin lower belly + glossy nose visor (material by cage face)
shell.data.materials.append(M["poly"])    # 1
shell.data.materials.append(M["sensor"])  # 2
_n = 16
for f in shell.data.polygons:
    if f.index >= (len(SECS) - 1) * _n:
        continue
    r, i = divmod(f.index, _n)
    ang = (i + 0.5) * 2 * math.pi / _n
    if math.sin(ang) < 0:
        f.material_index = 1
    elif r <= 1 and 3 <= i <= 4:
        f.material_index = 2
sub = shell.modifiers.new("sub", "SUBSURF")
sub.levels = sub.render_levels = 2

# Mid-height seam band (two-tone split line)
band = make(
    "Body_Seam",
    loft([section(x, w + 0.0012, (zb + zt) / 2 - 0.0035, (zb + zt) / 2 + 0.0005) for (x, w, zb, zt) in SECS[1:-1]], cap=True),
    M["poly"], auto=0,
)
bs = band.modifiers.new("sub", "SUBSURF")
bs.levels = bs.render_levels = 1

# Top deck plate
deck = make("Deck", box(0.25, 0.14, 0.010, T(0.0, 0, 0.061)), M["deck"])
bevel(deck, 0.012, 4, 30)
# Front status light strip
make("Deck_Status", box(0.004, 0.06, 0.003, T(0.124, 0, 0.0665)), M["signal"])

# GNSS puck + machined RTK collar & dorsal beacon
make("GNSS_Base", cyl(0.034, 0.031, 0.010, 40, T(-0.02, 0, 0.071)), M["poly"])
make("GNSS_Collar", cyl(0.0345, 0.0345, 0.0025, 40, T(-0.02, 0, 0.0725)), M["alu"])
make("GNSS_Ring", cyl(0.0315, 0.0315, 0.0018, 40, T(-0.02, 0, 0.076)), M["lidar_core"])
make("GNSS_Dome", sphere(0.030, 1, 1, 0.34, T(-0.02, 0, 0.077), 40, 16), M["deck"])

# Belly LiDAR / optical flow puck behind the gimbal
make("LiDAR_Body", cyl(0.024, 0.022, 0.016, 36, T(-0.045, 0, -0.050)), M["metal"])
make("LiDAR_Ring", cyl(0.0248, 0.0248, 0.003, 36, T(-0.045, 0, -0.052)), M["lidar_core"])
make("LiDAR_Window", cyl(0.021, 0.021, 0.004, 36, T(-0.045, 0, -0.058)), M["sensor"])

# Antenna fins (rear, angled outward)
for side in (1, -1):
    bm = box(0.030, 0.006, 0.050, T(0, 0, 0.025))
    for v in bm.verts:
        if v.co.z > 0.03:
            v.co.x *= 0.45
    xf(bm, T(-0.16, side * 0.06, 0.055) @ RX(-side * 18))
    o = make(f"Antenna_{'L' if side > 0 else 'R'}", bm, M["poly"])
    bevel(o, 0.002, 2)

# Battery: top-rear cassette with grip ridges and charge LEDs
bat = make("Battery", box(0.120, 0.118, 0.024, T(-0.135, 0, 0.060)), M["poly"])
bevel(bat, 0.008, 3)
for i in range(7):
    make(f"Battery_Grip{i}", box(0.0035, 0.10, 0.004, T(-0.188 + i * 0.0072, 0, 0.0735)), M["rubber"])
for i in range(4):
    make(f"Battery_LED{i}", box(0.004, 0.004, 0.0015, T(-0.092, -0.018 + i * 0.012, 0.0725)), M["led_g"] if i < 3 else M["poly"])

# Side vents (slats)
for side in (1, -1):
    for i in range(6):
        make(f"Vent_{side}_{i}", box(0.040, 0.004, 0.0032, T(0.105, side * 0.0960, -0.022 + i * 0.0072)), M["poly"])


# Obstacle-sensing stereo pairs (front, rear, sides, bottom)
def sensor_pair(name, pos, normal_rot, spacing=0.05, r=0.0065):
    for k, off in enumerate((-spacing / 2, spacing / 2)):
        m = T(*pos) @ normal_rot @ T(0, off, 0) @ RY(90)
        make(f"{name}_ring{k}", cyl(r + 0.003, r + 0.003, 0.004, 32, m), M["poly"])
        make(f"{name}_lens{k}", sphere(r, 1, 1, 0.45, m @ T(0, 0, 0.002), 24, 10), M["sensor"])


sensor_pair("Sensor_Front", (0.252, 0, 0.012), Matrix())
sensor_pair("Sensor_Rear", (-0.238, 0, 0.008), RZ(180), 0.04)
sensor_pair("Sensor_Left", (-0.08, 0.098, 0.028), RZ(90), 0.04, 0.005)
sensor_pair("Sensor_Right", (-0.08, -0.098, 0.028), RZ(-90), 0.04, 0.005)
sensor_pair("Sensor_Down", (-0.04, 0, -0.044), RY(90), 0.05, 0.006)


# Wordmark on both flanks
def wordmark(side):
    cu = bpy.data.curves.new(f"Mark_{side}", "FONT")
    cu.body = "DRONEFUZE"
    cu.size = 0.016
    cu.extrude = 0.0004
    cu.align_x = "CENTER"
    cu.space_character = 1.15
    o = bpy.data.objects.new(f"Mark_{side}", cu)
    scene.collection.objects.link(o)
    o.data.materials.append(M["signal"])
    if side > 0:
        o.matrix_world = T(-0.03, 0.1012, 0.016) @ RZ(180) @ RX(90)
    else:
        o.matrix_world = T(-0.03, -0.1012, 0.016) @ RX(90)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o.select_set(False)
    o.parent = root
    STATIC.append(o)


wordmark(1)
wordmark(-1)

# ----------------------------------------------------------------- arms + motors
R_MOTOR = 0.40
ARMS = {"FL": 40, "FR": -40, "RL": 140, "RR": -140}
ARM_Z = 0.018
motor_pos = {}


def blade(span_dir, mirror):
    """Twisted, tapered airfoil blade lofted along +X from hub."""
    stations = 14
    r0, r1 = 0.016, 0.198
    rings = []
    for s in range(stations):
        t = s / (stations - 1)
        r = r0 + (r1 - r0) * t
        chord = 0.024 + 0.026 * math.sin(math.pi * min(1, t * 1.35)) * (1 - 0.55 * t)
        if t > 0.9:
            chord *= max(0.25, 1 - (t - 0.9) * 6)
        twist = math.radians(24 - 16 * t)
        thick = 0.0042 * (1 - 0.65 * t) + 0.0006
        sweep = 0.010 * t * t
        k = 10
        upper, lower = [], []
        for i in range(k + 1):
            u = i / k
            yc = (u - 0.35) * chord
            camber = 0.06 * chord * math.sin(math.pi * u)
            th = thick * (1.0 - u) * (0.75 + 2.2 * math.sqrt(max(u, 1e-4)) * (1 - u))
            upper.append((yc, camber + th * 0.5))
            lower.append((yc, camber - th * 0.5))
        loop = upper + list(reversed(lower[1:-1]))
        pts = []
        for (yc, zc) in loop:
            y = yc * math.cos(twist) - zc * math.sin(twist)
            z = yc * math.sin(twist) + zc * math.cos(twist)
            pts.append(Vector((r, (y - sweep) * mirror, z)))
        if mirror < 0:
            pts.reverse()
        rings.append(pts)
    bm = loft(rings)
    return xf(bm, RZ(span_dir))


for key, ang in ARMS.items():
    a = math.radians(ang)
    d = Vector((math.cos(a), math.sin(a), 0))
    mpos = d * R_MOTOR
    motor_pos[key] = mpos
    root_pos = d * 0.085
    L = (mpos - root_pos).length
    rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    mid = (mpos + root_pos) / 2
    make(f"Arm_{key}", cyl(0.0175, 0.0135, L, 20, T(mid.x, mid.y, ARM_Z) @ rot), M["poly"])
    hp = d * 0.118 + Vector((0, 0, ARM_Z))
    hb = make(f"Hinge_{key}", box(0.05, 0.042, 0.034, T(*hp) @ RZ(ang)), M["poly"])
    bevel(hb, 0.006, 3)
    make(f"HingePin_{key}", cyl(0.007, 0.007, 0.040, 20, T(*hp)), M["alu"])
    bp = d * (R_MOTOR - 0.07) + Vector((0, 0, ARM_Z))
    make(f"ArmBand_{key}", cyl(0.0158, 0.0158, 0.006, 24, T(*bp) @ rot), M["signal"])

    mx, my = mpos.x, mpos.y
    pod = make(f"MotorPod_{key}", cyl(0.028, 0.025, 0.040, 32, T(mx, my, ARM_Z - 0.002)), M["poly"])
    bevel(pod, 0.003, 2)
    make(f"Stator_{key}", cyl(0.031, 0.031, 0.006, 40, T(mx, my, 0.041)), M["alu"])
    bell = make(f"Bell_{key}", cyl(0.033, 0.030, 0.026, 40, T(mx, my, 0.057)), M["metal"])
    bevel(bell, 0.002, 2)
    for i in range(18):
        fa = 2 * math.pi * i / 18
        make(f"Fin_{key}_{i}", box(0.003, 0.006, 0.018, T(mx + math.cos(fa) * 0.033, my + math.sin(fa) * 0.033, 0.055) @ RZ(math.degrees(fa))), M["metal"], auto=0)
    make(f"Cap_{key}", cyl(0.022, 0.018, 0.006, 32, T(mx, my, 0.073)), M["alu"])
    for i in range(4):
        sa = 2 * math.pi * i / 4 + math.pi / 4
        make(f"Screw_{key}_{i}", cyl(0.0022, 0.0022, 0.002, 12, T(mx + math.cos(sa) * 0.013, my + math.sin(sa) * 0.013, 0.0765)), M["poly"])

    # Landing leg: tapered strut splayed outward + anodized collar + rubber foot
    top = Vector((mx, my, ARM_Z - 0.02))
    foot = Vector((mx * 1.07, my * 1.07, -0.19))
    ld = foot - top
    lrot = ld.to_track_quat("Z", "Y").to_matrix().to_4x4()
    lm = (top + foot) / 2
    make(f"Leg_{key}", cyl(0.0125, 0.0085, ld.length, 16, T(*lm) @ lrot), M["poly"])
    collar = top.lerp(foot, 0.86)
    make(f"LegCollar_{key}", cyl(0.0105, 0.0105, 0.008, 16, T(*collar) @ lrot), M["alu"])
    make(f"Foot_{key}", sphere(0.016, 1.3, 1.3, 0.55, T(foot.x, foot.y, foot.z), 24, 10), M["rubber"])

    make(f"NavLED_{key}", sphere(0.008, 1, 1, 0.6, T(mx + d.x * 0.02, my + d.y * 0.02, ARM_Z - 0.021), 16, 8),
         M["led_g"] if key.startswith("F") else M["led_r"])

    # Propeller
    prop_parent = bpy.data.objects.new(f"Prop_{key}", None)
    scene.collection.objects.link(prop_parent)
    prop_parent.parent = root
    prop_parent.location = (mx, my, 0.083)
    mirror = 1 if key in ("FL", "RR") else -1
    make(f"PropHub_{key}", cyl(0.012, 0.010, 0.012, 32), M["alu"], parent=prop_parent, static=False)
    make(f"PropNut_{key}", sphere(0.007, 1, 1, 0.8, T(0, 0, 0.007), 20, 8), M["carbon"], parent=prop_parent, static=False)
    make(f"PropBlade_{key}_a", blade(0, mirror), M["carbon"], parent=prop_parent, static=False, auto=60)
    make(f"PropBlade_{key}_b", blade(180, mirror), M["carbon"], parent=prop_parent, static=False, auto=60)
    make(f"PropTip_{key}", box(0.012, 0.020, 0.0052, T(0.186, -0.004 * mirror, 0.0005)), M["signal"], parent=prop_parent, static=False)

# ----------------------------------------------------------------- gimbal
GX = 0.19
make("Gimbal_DamperTop", box(0.075, 0.07, 0.006, T(GX, 0, -0.046)), M["poly"])
for i, (dx, dy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))):
    make(f"Gimbal_Damper{i}", sphere(0.0075, 1, 1, 0.9, T(GX + dx * 0.026, dy * 0.024, -0.054), 16, 8), M["rubber"])
make("Gimbal_DamperBottom", box(0.068, 0.062, 0.005, T(GX, 0, -0.062)), M["poly"])

yaw = bpy.data.objects.new("Gimbal_Yaw", None)
scene.collection.objects.link(yaw)
yaw.parent = root
yaw.location = (GX, 0, -0.064)


def gpart(name, bm, mat, parent):
    return make(name, bm, mat, parent=parent, static=False)


gpart("Gimbal_YawMotor", cyl(0.019, 0.019, 0.020, 40, T(0, 0, -0.010)), M["metal"], yaw)
yoke = gpart("Gimbal_Yoke", box(0.020, 0.010, 0.052, T(0.0, 0.050, -0.040)), M["poly"], yaw)
bevel(yoke, 0.003, 2)
yt = gpart("Gimbal_YokeTop", box(0.020, 0.060, 0.010, T(0.0, 0.025, -0.019)), M["poly"], yaw)
bevel(yt, 0.003, 2)

pitch = bpy.data.objects.new("Gimbal_Pitch", None)
scene.collection.objects.link(pitch)
pitch.parent = yaw
pitch.location = (0, 0, -0.058)

gpart("Gimbal_PitchMotor", cyl(0.017, 0.017, 0.014, 40, T(0, 0.046, 0) @ RX(90)), M["metal"], pitch)
gpart("Gimbal_PitchCap", cyl(0.010, 0.010, 0.016, 24, T(0, 0.055, 0) @ RX(90)), M["alu"], pitch)
cpod = gpart("Camera_Pod", box(0.078, 0.078, 0.066, T(0.004, 0, 0)), M["shell"], pitch)
bevel(cpod, 0.014, 4, 30)
face = gpart("Camera_Faceplate", box(0.006, 0.070, 0.058, T(0.045, 0, 0)), M["poly"], pitch)
bevel(face, 0.006, 3)


def lens(name, y, z, r, glass_mat, depth=0.012):
    gpart(f"{name}_Barrel", cyl(r + 0.0045, r + 0.0028, depth, 40, T(0.050, y, z) @ RY(90)), M["poly"], pitch)
    gpart(f"{name}_Ring", cyl(r + 0.0028, r + 0.0028, 0.0022, 40, T(0.050 + depth / 2, y, z) @ RY(90)), M["alu"], pitch)
    gpart(f"{name}_Aperture", cyl(r * 0.78, r * 0.78, 0.0015, 32, T(0.049 + depth / 2, y, z) @ RY(90)), M["metal"], pitch)
    gpart(f"{name}_Glass", sphere(r, 0.35, 1, 1, T(0.050 + depth / 2, y, z), 32, 12), glass_mat, pitch)


lens("Lens_Wide", -0.016, 0.008, 0.0145, M["glass"], 0.014)
lens("Lens_Thermal", 0.018, 0.008, 0.011, M["germ"], 0.010)
lens("Lens_Range", 0.001, -0.017, 0.0055, M["sensor"], 0.006)
gpart("Camera_StatusLED", sphere(0.0022, 1, 1, 1, T(0.049, 0.024, -0.019), 12, 6), M["led_r"], pitch)
gpart("Camera_AccentBand", box(0.004, 0.068, 0.003, T(0.044, 0, 0.028)), M["lidar_core"], pitch)


# ----------------------------------------------------------------- anchors
def anchor(name, loc, parent=root):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    e.parent = parent
    e.location = loc
    return e


anchor("Anchor_Gimbal", (0.07, 0, 0), pitch)
anchor("Anchor_GNSS", (-0.02, 0, 0.09))
anchor("Anchor_Prop", (motor_pos["FL"].x, motor_pos["FL"].y, 0.09))
anchor("Anchor_Prop_FR", (motor_pos["FR"].x, motor_pos["FR"].y, 0.09))
anchor("Anchor_Battery", (-0.135, 0, 0.078))
anchor("Anchor_Sensors", (0.262, 0, 0.012))
anchor("Anchor_Tail", (-0.23, 0, 0.02))
anchor("Anchor_LiDAR", (-0.045, 0, -0.06))

# ----------------------------------------------------------------- finalize
bpy.context.view_layer.update()


def apply_all(o):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


for o in [o for o in scene.objects if o.type == "MESH"]:
    apply_all(o)

bpy.ops.object.select_all(action="DESELECT")
for o in STATIC:
    o.select_set(True)
bpy.context.view_layer.objects.active = shell
bpy.ops.object.join()
shell.name = "Airframe"
shell.data.name = "Airframe"


def join_children(parent, name):
    kids = [c for c in parent.children if c.type == "MESH"]
    if not kids:
        return
    bpy.ops.object.select_all(action="DESELECT")
    for k in kids:
        k.select_set(True)
    bpy.context.view_layer.objects.active = kids[0]
    bpy.ops.object.join()
    kids[0].name = name
    kids[0].data.name = name


for key in ARMS:
    join_children(bpy.data.objects[f"Prop_{key}"], f"PropMesh_{key}")
join_children(pitch, "GimbalPitchMesh")
join_children(yaw, "GimbalYawMesh")

stats = {"tris": 0}
for o in scene.objects:
    if o.type == "MESH":
        o.data.calc_loop_triangles()
        stats["tris"] += len(o.data.loop_triangles)
        stats[o.name] = len(o.data.loop_triangles)
print("STATS", stats)

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_yup=True,
    export_normals=True,
    export_texcoords=False,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
)
print("EXPORTED", OUT_GLB)

# ----------------------------------------------------------------- preview render
if OUT_PNG:
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 55
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    cam.location = (1.05, -1.15, 0.48)
    cam.rotation_euler = (Vector((0, 0, -0.03)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    def light(name, loc, energy, size, color):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy, ld.size, ld.color = energy, size, color
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

    light("Key", (1.0, -1.2, 1.3), 160, 1.4, (1, 0.95, 0.88))
    light("Rim", (-1.4, 1.0, 0.7), 260, 1.0, (0.65, 0.78, 1.0))
    light("Fill", (0.2, 1.4, -0.7), 30, 2.0, (1, 1, 1))
    w = bpy.data.worlds.new("W")
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.03, 0.035, 0.04, 1)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = PNG_W
    scene.render.resolution_y = int(PNG_W * 2 / 3)
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    print("RENDERED", OUT_PNG)
