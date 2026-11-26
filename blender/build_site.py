"""
DroneFuze — inspection site diorama (desert basin: construction, solar warehouse, homes).

Run headless:
  blender --background --factory-startup --python blender/build_site.py -- <out.glb> [preview.png] [width]

Blender axes: +X east, +Y north, +Z up. Units: metres. Site ~260 m square + distant ridgeline.
Every mesh is merged per *material class* so the website can drive a per-class
thermal / survey shader. Named nodes consumed by the website:
  Crane_Slew          tower-crane slewing unit (rotate about Z)
  Truck               moving haul truck (animated along the access road)
  Anchor_*            points of interest for HUD markers
"""
import bpy, bmesh, math, sys, os, random
from mathutils import Vector, Matrix, noise

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT_GLB = os.path.abspath(argv[0]) if argv else os.path.abspath("site.glb")
OUT_PNG = os.path.abspath(argv[1]) if len(argv) > 1 else None
PNG_W = int(argv[2]) if len(argv) > 2 else 1200

random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def srgb(h):
    h = h.lstrip("#")
    r, g, b = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b), 1)


def material(name, color, rough=0.85, metal=0.0, vcol=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if vcol:
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Col"
        nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    return m


# Material classes (names are the contract with the web shader)
CLASSES = {
    "Ground": ("#B49A78", 0.95, 0.0, True),
    "Pad": ("#A58866", 0.97, 0.0, False),
    "Gravel": ("#8E8478", 0.95, 0.0, False),
    "Asphalt": ("#3A3B3D", 0.9, 0.0, False),
    "Marking": ("#E9E6DC", 0.7, 0.0, False),
    "Concrete": ("#B8B4AC", 0.88, 0.0, False),
    "Rebar": ("#5A4A3C", 0.7, 0.6, False),
    "Steel": ("#6F757A", 0.45, 0.8, False),
    "CraneYellow": ("#E2B024", 0.55, 0.1, False),
    "RoofMetal": ("#C9CCCB", 0.45, 0.7, False),
    "Wall": ("#D7D1C4", 0.85, 0.0, False),
    "WallWarm": ("#C9B79C", 0.85, 0.0, False),
    "RoofTile": ("#8C5A43", 0.8, 0.0, False),
    "RoofShingle": ("#4E5054", 0.85, 0.0, False),
    "RoofLeak": ("#47494C", 0.9, 0.0, False),
    "Solar": ("#1B2740", 0.18, 0.4, False),
    "SolarHot": ("#1B2740", 0.18, 0.4, False),
    "SolarFrame": ("#B5B9BC", 0.35, 0.9, False),
    "Glass": ("#2C3A44", 0.08, 0.6, False),
    "Water": ("#3FA7B5", 0.05, 0.0, False),
    "Tree": ("#5F6B3A", 0.9, 0.0, False),
    "Shrub": ("#6E6A45", 0.95, 0.0, False),
    "Trunk": ("#5B4636", 0.9, 0.0, False),
    "Container": ("#2F5D7C", 0.6, 0.3, False),
    "ContainerRed": ("#8E3B2E", 0.6, 0.3, False),
    "Vehicle": ("#E8E6E1", 0.35, 0.5, False),
    "VehicleDark": ("#2A2D31", 0.4, 0.5, False),
    "Tyre": ("#141516", 0.9, 0.0, False),
    "Dirt": ("#8F7255", 0.98, 0.0, False),
    "Fence": ("#8A8F92", 0.5, 0.7, False),
    "Ridge": ("#7E6F63", 1.0, 0.0, False),
    "Plain": ("#AE9573", 1.0, 0.0, False),
}
MAT = {k: material(k, *v) for k, v in CLASSES.items()}
BUCKETS = {k: bmesh.new() for k in CLASSES}


def T(x, y, z): return Matrix.Translation((x, y, z))
def RX(a): return Matrix.Rotation(math.radians(a), 4, "X")
def RY(a): return Matrix.Rotation(math.radians(a), 4, "Y")
def RZ(a): return Matrix.Rotation(math.radians(a), 4, "Z")
def S(x, y, z): return Matrix.Diagonal((x, y, z, 1))


def add(cls, bm_src, mat=Matrix()):
    """Merge a temporary bmesh into its material bucket."""
    bmesh.ops.transform(bm_src, matrix=mat, verts=bm_src.verts)
    me = bpy.data.meshes.new("tmp")
    bm_src.to_mesh(me)
    bm_src.free()
    BUCKETS[cls].from_mesh(me)
    bpy.data.meshes.remove(me)


def box(cls, cx, cy, z0, sx, sy, sz, rot=0.0, extra=Matrix()):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    add(cls, bm, extra @ T(cx, cy, z0 + sz / 2) @ RZ(rot) @ S(sx, sy, sz))


def cyl(cls, cx, cy, z0, r, h, segs=10, r2=None, mat=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=h)
    add(cls, bm, mat if mat is not None else T(cx, cy, z0 + h / 2))


def ico(cls, cx, cy, cz, r, sx=1, sy=1, sz=1, sub=1, jitter=0.18):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts:
        n = noise.noise(v.co * 1.7 + Vector((cx, cy, cz)) * 0.13)
        v.co *= 1 + n * jitter
    add(cls, bm, T(cx, cy, cz) @ S(sx, sy, sz))


def bar(cls, a, b, r=0.08, segs=4):
    a, b = Vector(a), Vector(b)
    d = b - a
    rot = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=segs, radius1=r, radius2=r, depth=d.length)
    add(cls, bm, T(*((a + b) / 2)) @ rot)


def anchor(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    scene.collection.objects.link(e)
    e.location = loc
    e.parent = parent
    return e


# ----------------------------------------------------------------- terrain
SIZE, RES = 300.0, 120
PADS = [  # flat graded areas (x0, y0, x1, y1, z)
    (-78, -30, 16, 52, 0.0),   # construction lot
    (38, -36, 112, 24, 0.0),   # warehouse + parking
    (34, 40, 128, 126, 0.6),   # residential
    (-140, -50, 140, -32, 0.0),  # main road corridor
    (22, -40, 36, 140, 0.0),   # north road
]


def pad_weight(x, y):
    w, z = 0.0, 0.0
    for (x0, y0, x1, y1, pz) in PADS:
        dx = max(x0 - x, 0, x - x1)
        dy = max(y0 - y, 0, y - y1)
        d = math.hypot(dx, dy)
        k = max(0.0, 1 - d / 14.0)
        k = k * k * (3 - 2 * k)
        if k > w:
            w, z = k, pz
    return w, z


def height(x, y):
    p = Vector((x * 0.012, y * 0.012, 0))
    h = noise.fractal(p, 0.6, 2.0, 4) * 4.0
    h += noise.noise(Vector((x * 0.004, y * 0.004, 3.1))) * 6.0
    # basin rises gently to the north-west
    h += max(0.0, (-x + y) * 0.02)
    w, pz = pad_weight(x, y)
    return h * (1 - w) + pz * w


bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=RES, y_segments=RES, size=SIZE / 2)
for v in bm.verts:
    v.co.z = height(v.co.x, v.co.y)
me = bpy.data.meshes.new("Ground")
bm.to_mesh(me)
bm.free()
col = me.color_attributes.new("Col", "BYTE_COLOR", "POINT")
base_a, base_b, base_c = Vector(srgb("#C2A783")[:3]), Vector(srgb("#9C8566")[:3]), Vector(srgb("#7C7556")[:3])
for i, v in enumerate(me.vertices):
    x, y = v.co.x, v.co.y
    n1 = noise.noise(Vector((x * 0.03, y * 0.03, 1.7))) * 0.5 + 0.5
    n2 = noise.noise(Vector((x * 0.11, y * 0.11, 9.2))) * 0.5 + 0.5
    c = base_a.lerp(base_b, n1)
    w, _ = pad_weight(x, y)
    if w < 0.4:
        c = c.lerp(base_c, max(0.0, n2 - 0.55) * 1.4)  # scrub patches off-pad
    col.data[i].color = (c.x, c.y, c.z, 1)
me.color_attributes.active_color = col
for p in me.polygons:
    p.use_smooth = True
ground = bpy.data.objects.new("Ground", me)
scene.collection.objects.link(ground)
me.materials.append(MAT["Ground"])

# ----------------------------------------------------------------- roads
def road(x0, y0, x1, y1, w, dash_axis):
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    lx, ly = abs(x1 - x0), abs(y1 - y0)
    box("Asphalt", cx, cy, 0.0, lx if dash_axis == "x" else w, ly if dash_axis == "y" else w, 0.12)
    L = lx if dash_axis == "x" else ly
    n = int(L / 9)
    for i in range(n):
        t = -L / 2 + 4.5 + i * 9
        if dash_axis == "x":
            box("Marking", cx + t, cy, 0.12, 4.0, 0.18, 0.02)
        else:
            box("Marking", cx, cy + t, 0.12, 0.18, 4.0, 0.02)
    # edge lines
    for s in (-1, 1):
        if dash_axis == "x":
            box("Marking", cx, cy + s * (w / 2 - 0.35), 0.12, lx, 0.14, 0.02)
        else:
            box("Marking", cx + s * (w / 2 - 0.35), cy, 0.12, 0.14, ly, 0.02)

road(-150, -41, 150, -41, 11, "x")
road(29, -35.5, 29, 150, 9, "y")
# cul-de-sac spur
box("Asphalt", 60, 82, 0.6, 50, 8, 0.12)
cyl("Asphalt", 88, 82, 0.6, 9, 0.12, 24)

# ----------------------------------------------------------------- construction site
CX, CY = -36, 12
box("Pad", CX + 2, CY + 6, 0.0, 88, 78, 0.06)
# gravel haul route into the lot
box("Gravel", 0, -30, 0.0, 10, 18, 0.08)
# perimeter fence
fx0, fy0, fx1, fy1 = -77, -28, 13, 50
posts = []
for (ax, ay, bx, by) in ((fx0, fy0, fx1, fy0), (fx1, fy0, fx1, fy1), (fx1, fy1, fx0, fy1), (fx0, fy1, fx0, fy0)):
    L = math.hypot(bx - ax, by - ay)
    n = int(L / 4)
    for i in range(n):
        t = i / n
        px, py = ax + (bx - ax) * t, ay + (by - ay) * t
        if fy0 - 1 < py < fy0 + 1 and -6 < px < 6:
            continue  # gate
        box("Fence", px, py, 0, 0.08, 0.08, 2.0)
    for hz in (0.25, 1.95):
        box("Fence", (ax + bx) / 2, (ay + by) / 2, hz, max(abs(bx - ax), 0.05), max(abs(by - ay), 0.05), 0.05)

FLOOR, NF = 3.8, 6
BW, BD = 38, 22
for f in range(NF):
    z = f * FLOOR
    if f <= 3:
        box("Concrete", CX, CY, z, BW, BD, 0.35)
    elif f == 4:
        box("Concrete", CX - BW * 0.2, CY, z, BW * 0.6, BD, 0.35)  # partial pour
    # columns
    for i in range(7):
        for j in range(4):
            px = CX - BW / 2 + 1 + i * (BW - 2) / 6
            py = CY - BD / 2 + 1 + j * (BD - 2) / 3
            if f < 4:
                box("Concrete", px, py, z + 0.35, 0.6, 0.6, FLOOR - 0.35)
            elif f == 4 and i <= 3:
                box("Concrete", px, py, z + 0.35, 0.6, 0.6, FLOOR - 0.35)
            elif f == 4 and i > 3:
                # exposed rebar starters on unpoured bay
                for k in range(4):
                    box("Rebar", px + (k % 2 - 0.5) * 0.35, py + (k // 2 - 0.5) * 0.35, z, 0.05, 0.05, 1.6)
    # slab edge formwork on partial floor
box("Steel", CX + BW * 0.1 + 0.1, CY, 4 * FLOOR, 0.15, BD, 0.9)
# roof parapet on level 4 slab (top of poured area)
box("Concrete", CX - BW * 0.2, CY, 5 * FLOOR, BW * 0.6, BD, 0.35)
# core (lift/stair) rising above
box("Concrete", CX - 12, CY + 3, 0, 7, 7, 6 * FLOOR + 1.5)
# scaffold on south face
sy = CY - BD / 2 - 1.2
for i in range(20):
    x = CX - BW / 2 + i * BW / 19
    bar("Steel", (x, sy, 0), (x, sy, 4 * FLOOR + 2), 0.05)
    bar("Steel", (x, sy - 1.1, 0), (x, sy - 1.1, 4 * FLOOR + 2), 0.05)
for lv in range(9):
    z = 0.4 + lv * 2.0
    bar("Steel", (CX - BW / 2, sy, z), (CX + BW / 2, sy, z), 0.04)
    bar("Steel", (CX - BW / 2, sy - 1.1, z), (CX + BW / 2, sy - 1.1, z), 0.04)
    box("Wall", CX, sy - 0.55, z, BW, 1.0, 0.06)  # planks
# material stockpiles
for (px, py, r, h) in ((-66, 38, 6, 3.2), (-58, 42, 4, 2.2), (2, 36, 5, 2.6)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r, radius2=r * 0.25, depth=h)
    for v in bm.verts:
        v.co += v.co.normalized() * noise.noise(v.co * 0.6) * 0.5 if v.co.length > 0 else Vector()
    add("Dirt", bm, T(px, py, h / 2))
# rebar bundles & steel stacks
for k in range(5):
    box("Rebar", -70 + k * 1.4, 22, 0.06, 0.9, 10, 0.4)
for k in range(3):
    box("Steel", -8, 32 + k * 1.2, 0.06, 12, 0.6, 0.6)
# perimeter site light towers + generator skids
for (lx, ly) in ((-72, -22), (8, -22), (8, 44), (-72, 44)):
    box("CraneYellow", lx, ly, 0.06, 1.4, 1.4, 0.9)
    cyl("Steel", lx, ly, 0.96, 0.12, 7.2, 8)
    box("Steel", lx, ly, 8.1, 1.1, 0.45, 0.4)
box("ContainerRed", -16, -16, 0.06, 4.2, 1.8, 1.9)
box("Steel", -16, -16, 1.96, 3.8, 1.4, 0.25)
# containers (site office)
box("Container", -68, -18, 0.06, 12.2, 2.45, 2.6)
box("ContainerRed", -68, -14.5, 0.06, 6.1, 2.45, 2.6)
box("Container", -54, -18, 0.06, 12.2, 2.45, 2.6, rot=0)
for i in range(30):  # corrugation ribs
    box("Container", -74 + i * 0.4, -16.7, 0.2, 0.08, 0.1, 2.3)

# tower crane
CRX, CRY, CRH = -9, 18, 46
mast_w = 2.0
for (dx, dy) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
    bar("CraneYellow", (CRX + dx, CRY + dy, 0), (CRX + dx, CRY + dy, CRH), 0.12, 4)
seg = 3.0
for k in range(int(CRH / seg)):
    z0, z1 = k * seg, (k + 1) * seg
    pts = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for a in range(4):
        (ax, ay), (bx, by) = pts[a], pts[(a + 1) % 4]
        bar("CraneYellow", (CRX + ax, CRY + ay, z0), (CRX + bx, CRY + by, z1), 0.06, 4)
        bar("CraneYellow", (CRX + ax, CRY + ay, z1), (CRX + bx, CRY + by, z1), 0.06, 4)
box("Concrete", CRX, CRY, 0, 6, 6, 1.0)  # base

crane = bpy.data.objects.new("Crane_Slew", None)
scene.collection.objects.link(crane)
crane.location = (CRX, CRY, CRH)
SLEW = {k: bmesh.new() for k in ("CraneYellow", "Concrete", "Glass", "Steel")}


def sadd(cls, bm_src, mat):
    bmesh.ops.transform(bm_src, matrix=mat, verts=bm_src.verts)
    me = bpy.data.meshes.new("tmp")
    bm_src.to_mesh(me)
    bm_src.free()
    SLEW[cls].from_mesh(me)
    bpy.data.meshes.remove(me)


def sbox(cls, cx, cy, cz, sx, sy, sz):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sadd(cls, bm, T(cx, cy, cz) @ S(sx, sy, sz))


def sbar(cls, a, b, r=0.06):
    a, b = Vector(a), Vector(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=4, radius1=r, radius2=r, depth=d.length)
    sadd(cls, bm, T(*((a + b) / 2)) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4())


# slewing ring + cab + apex
sbox("CraneYellow", 0, 0, 0.6, 2.6, 2.6, 1.2)
sbox("Glass", 1.6, -1.2, 1.6, 1.6, 1.4, 1.8)
sbox("CraneYellow", 1.6, -1.2, 2.6, 1.8, 1.6, 0.2)
sbar("CraneYellow", (0, 0, 1.2), (0, 0, 8.5), 0.18)
# jib (triangular lattice) toward +X, counter-jib toward -X
JIB, CJ = 48, 14
for s in (-1, 1):
    sbar("CraneYellow", (0, s * 0.9, 1.2), (JIB, s * 0.9, 1.2), 0.08)
sbar("CraneYellow", (0, 0, 2.8), (JIB, 0, 2.4), 0.08)
for k in range(int(JIB / 2.4)):
    x0, x1 = k * 2.4, (k + 1) * 2.4
    for s in (-1, 1):
        sbar("CraneYellow", (x0, s * 0.9, 1.2), (x1, 0, 2.8 - 0.4 * x1 / JIB), 0.04)
    sbar("CraneYellow", (x1, -0.9, 1.2), (x1, 0.9, 1.2), 0.04)
sbar("Steel", (0, 0, 8.5), (JIB * 0.7, 0, 2.6), 0.035)  # pendant ties
sbar("Steel", (0, 0, 8.5), (-CJ, 0, 1.6), 0.035)
for s in (-1, 1):
    sbar("CraneYellow", (0, s * 1.2, 1.2), (-CJ, s * 1.2, 1.2), 0.1)
sbox("Concrete", -CJ + 2.5, 0, 0.4, 4, 2.6, 2.4)  # counterweights
# trolley + hook block hanging over the building
sbox("Steel", 26, 0, 0.9, 1.6, 2.0, 0.5)
sbar("Steel", (26, 0, 0.6), (26, 0, -26), 0.03)
sbox("CraneYellow", 26, 0, -26.5, 1.0, 0.8, 1.2)
crane.rotation_euler = (0, 0, math.radians(195))

# ----------------------------------------------------------------- warehouse + solar
WX, WY, WW, WD, WH = 75, -2, 56, 34, 9
box("Wall", WX, WY, 0, WW, WD, WH)
box("RoofMetal", WX, WY, WH, WW, WD, 0.3)
for s in (-1, 1):  # parapets
    box("Wall", WX, WY + s * (WD / 2 - 0.2), WH, WW, 0.4, 1.0)
    box("Wall", WX + s * (WW / 2 - 0.2), WY, WH, 0.4, WD, 1.0)
# loading docks on south face
for i in range(6):
    box("VehicleDark", WX - 20 + i * 7, WY - WD / 2 - 0.05, 0.3, 4, 0.2, 4.2)
# rooftop HVAC & solar inverter/combiner skids
for (hx, hy) in ((WX + 22, WY + 12), (WX + 22, WY + 7)):
    box("Steel", hx, hy, WH + 0.3, 3.5, 2.5, 1.8)
    cyl("Steel", hx, hy, WH + 2.1, 0.8, 0.3, 12)
for (ix, iy) in ((WX + 22, WY - 6), (WX + 22, WY - 10)):
    box("RoofMetal", ix, iy, WH + 0.3, 2.2, 1.4, 1.2)
    box("Steel", ix - 1.1, iy, WH + 0.3, 0.25, 1.2, 0.9)
# solar array: 7 rows x 20 panels, tilted 12 deg to south
HOT = (3, 13)
hot_pos = None
for r in range(7):
    for c in range(20):
        px = WX - WW / 2 + 4 + c * 2.05
        py = WY - WD / 2 + 4 + r * 3.6
        if px > WX + 18:
            continue
        cls = "SolarHot" if (r, c) == HOT else "Solar"
        m = T(px, py, WH + 0.9) @ RX(12)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        add(cls, bm, m @ S(1.95, 1.0 * 2.9, 0.05))
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        add("SolarFrame", bm, m @ T(0, 0, -0.04) @ S(2.0, 3.0, 0.04))
        if (r, c) == HOT:
            hot_pos = (px, py, WH + 1.2)
    # rack rail
    box("SolarFrame", WX - 2, WY - WD / 2 + 4 + r * 3.6 - 1.0, WH + 0.3, 40, 0.12, 0.5)
# parking lot + stalls + cars
box("Asphalt", WX, -29, 0.0, 54, 12, 0.1)
for i in range(18):
    box("Marking", WX - 25 + i * 3, -29, 0.1, 0.12, 5.2, 0.02)
CAR_COLORS = ["Vehicle", "VehicleDark", "Vehicle", "ContainerRed", "Vehicle", "Container"]


def car(x, y, rot, cls):
    m = T(x, y, 0.1) @ RZ(rot)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    add(cls, bm, m @ T(0, 0, 0.65) @ S(4.4, 1.85, 0.75))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    add("Glass", bm, m @ T(-0.2, 0, 1.25) @ S(2.4, 1.6, 0.5))
    for (wx, wy) in ((1.4, 0.85), (1.4, -0.85), (-1.4, 0.85), (-1.4, -0.85)):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.36, radius2=0.36, depth=0.25)
        add("Tyre", bm, m @ T(wx, wy, 0.36) @ RX(90))


for i, slot in enumerate((1, 2, 4, 7, 8, 11, 13, 16)):
    car(WX - 23.5 + slot * 3, -29 + (1.5 if i % 2 else -1.5), 90, CAR_COLORS[i % len(CAR_COLORS)])

# ----------------------------------------------------------------- residential
HOUSES = [(48, 98, 0), (66, 98, 0), (84, 100, 0), (100, 92, 30), (50, 66, 180), (68, 66, 180), (86, 64, 180), (104, 70, 150)]
LEAK_HOUSE = 1
leak_pos = None


def hip_roof(cls, cx, cy, z, w, d, h, rot):
    bm = bmesh.new()
    ridge = max(0.0, (w - d) / 2)
    vs = [bm.verts.new(p) for p in (
        (-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0),
        (-ridge, 0, h), (ridge, 0, h))]
    f = bm.faces.new
    f((vs[0], vs[1], vs[5], vs[4])); f((vs[1], vs[2], vs[5])); f((vs[2], vs[3], vs[4], vs[5])); f((vs[3], vs[0], vs[4]))
    f((vs[3], vs[2], vs[1], vs[0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    add(cls, bm, T(cx, cy, z) @ RZ(rot) @ S(1.04, 1.06, 1))


for idx, (hx, hy, rot) in enumerate(HOUSES):
    z0 = 0.6
    w, d = 14 + (idx % 3), 10 + (idx % 2) * 2
    box("Wall" if idx % 2 else "WallWarm", hx, hy, z0, w, d, 3.4, rot=rot)
    box("WallWarm", hx + 2, hy, z0 + 3.4, w * 0.5, d * 0.9, 0.01, rot=rot)
    hip_roof("RoofTile" if idx % 3 else "RoofShingle", hx, hy, z0 + 3.4, w, d, 2.6, math.radians(rot))
    # garage wing
    gm = T(hx, hy, 0) @ RZ(rot)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    add("Wall" if idx % 2 else "WallWarm", bm, gm @ T(w / 2 + 3, -1, z0 + 1.5) @ S(6, 7, 3.0))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    add("RoofShingle", bm, gm @ T(w / 2 + 3, -1, z0 + 3.1) @ S(6.4, 7.4, 0.25))
    # driveway toward street
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    add("Concrete", bm, T(hx, hy, 0) @ RZ(rot) @ T(w / 2 + 3, -(d / 2 + 4), z0 + 0.02) @ S(5, 8, 0.06))
    # backyard pool on alternate houses
    if idx % 2 == 0:
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
        add("Concrete", bm, gm @ T(-1, d / 2 + 6, z0 + 0.02) @ S(11, 6.4, 0.08))
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
        add("Water", bm, gm @ T(-1, d / 2 + 6, z0 + 0.06) @ S(8, 4, 0.06))
    if idx == LEAK_HOUSE:
        # damp patch on the south roof plane (visible as darker staining, cold in thermal)
        lm = T(hx, hy, z0 + 3.4) @ RZ(math.radians(rot)) @ T(-2.2, -d / 4 - 0.15, 1.32) @ RX(-math.degrees(math.atan2(2.6, d / 2)))
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
        add("RoofLeak", bm, lm @ S(3.4, 2.6, 0.06))
        leak_pos = (hx - 2.2, hy - d / 4, z0 + 4.8)
    # yard trees
    for t in range(2):
        tx = hx + random.uniform(-w / 2, w / 2)
        ty = hy + (d / 2 + 9) * (1 if t == 0 else -1) * (1 if hy > 82 else -1) * (1 if t == 0 else 0.0) + random.uniform(-2, 2)
        cyl("Trunk", tx, ty, z0, 0.25, 3.0, 6)
        for k in range(3):
            ico("Tree", tx + random.uniform(-1, 1), ty + random.uniform(-1, 1), z0 + 3.8 + k * 0.6, 2.0 - k * 0.3, 1, 1, 0.8)

# palms along the north road
for i in range(12):
    px, py = 34.5, -24 + i * 13
    cyl("Trunk", px, py, 0, 0.32, 9, 6, 0.22)
    for k in range(7):
        a = 2 * math.pi * k / 7
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        add("Tree", bm, T(px, py, 9) @ RZ(math.degrees(a)) @ T(2.0, 0, -0.4) @ RY(18) @ S(4.0, 0.9, 0.08))

# desert shrubs + Mojave rock outcrops scattered off-pad
count = 0
while count < 190:
    x, y = random.uniform(-148, 148), random.uniform(-148, 148)
    w, _ = pad_weight(x, y)
    if w > 0.05 or (-46 < y < -36):
        continue
    r = random.uniform(0.5, 1.4)
    if count % 7 == 0:
        ico("Dirt", x, y, height(x, y) + r * 0.25, r * 1.35, 1.4, 1.1, 0.65, 1, 0.28)
    else:
        ico("Shrub", x, y, height(x, y) + r * 0.35, r, 1, 1, 0.6, 1, 0.35)
    count += 1

# ----------------------------------------------------------------- haul truck (animated)
truck = bpy.data.objects.new("Truck", None)
scene.collection.objects.link(truck)
truck.location = (-120, -43.2, 0.12)
TRUCK = {k: bmesh.new() for k in ("CraneYellow", "VehicleDark", "Glass", "Tyre", "Dirt")}


def tadd(cls, mat):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)
    me = bpy.data.meshes.new("tmp")
    bm.to_mesh(me); bm.free()
    TRUCK[cls].from_mesh(me)
    bpy.data.meshes.remove(me)


tadd("CraneYellow", T(3.2, 0, 1.6) @ S(2.4, 2.5, 2.2))     # cab
tadd("Glass", T(4.3, 0, 2.1) @ S(0.3, 2.2, 0.9))
tadd("VehicleDark", T(0, 0, 0.9) @ S(9.0, 2.4, 0.5))      # chassis
tadd("CraneYellow", T(-1.4, 0, 2.2) @ S(5.6, 2.5, 2.0))   # dump body
tadd("Dirt", T(-1.4, 0, 3.25) @ S(5.0, 2.2, 0.35))
for (wx, wy) in ((3.2, 1.2), (3.2, -1.2), (-0.8, 1.2), (-0.8, -1.2), (-2.6, 1.2), (-2.6, -1.2)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.55, radius2=0.55, depth=0.5)
    bmesh.ops.transform(bm, matrix=T(wx, wy, 0.55) @ RX(90), verts=bm.verts)
    me = bpy.data.meshes.new("tmp"); bm.to_mesh(me); bm.free()
    TRUCK["Tyre"].from_mesh(me); bpy.data.meshes.remove(me)

# ----------------------------------------------------------------- distant ridgeline (fog silhouette)
bm = bmesh.new()
RING, R0, R1 = 96, 530, 900
rows = []
for j in range(4):
    row = []
    for i in range(RING):
        a = 2 * math.pi * i / RING
        r = R0 + (R1 - R0) * j / 3
        hgt = 0
        if 0 < j < 3:
            n = noise.fractal(Vector((math.cos(a) * 3, math.sin(a) * 3, j * 0.7)), 0.7, 2.0, 4)
            hgt = (60 + 110 * (n * 0.5 + 0.5)) * (1.0 if j == 2 else 0.55)
            hgt *= 0.6 + 0.6 * max(0.0, math.cos(a - math.radians(120)))  # taller range to the north-west
        row.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, hgt - 2)))
    rows.append(row)
for j in range(3):
    for i in range(RING):
        bm.faces.new((rows[j][i], rows[j][(i + 1) % RING], rows[j + 1][(i + 1) % RING], rows[j + 1][i]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
add("Ridge", bm)

# far desert plain: annulus from the terrain edge out to the ridge foot (no void under fog)
bm = bmesh.new()
RADII = [148, 175, 220, 300, 420, 540]
rows = []
for j, r in enumerate(RADII):
    row = []
    for i in range(RING):
        a = 2 * math.pi * i / RING
        x, y = math.cos(a) * r, math.sin(a) * r
        if j == 0:
            # clamp the inner ring onto the square terrain edge
            k = 149.5 / max(abs(math.cos(a)), abs(math.sin(a))) / r
            x, y = x * min(k, 1.0), y * min(k, 1.0)
            z = height(x, y) - 0.05
        else:
            z = noise.noise(Vector((x * 0.01, y * 0.01, 4.0))) * 3.0 + max(0.0, (-x + y) * 0.02) * (1 - j / 6) - 1.0 * (j / 5)
        row.append(bm.verts.new((x, y, z)))
    rows.append(row)
for j in range(len(RADII) - 1):
    for i in range(RING):
        bm.faces.new((rows[j][i], rows[j][(i + 1) % RING], rows[j + 1][(i + 1) % RING], rows[j + 1][i]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
add("Plain", bm)

# ----------------------------------------------------------------- emit merged meshes
def emit(name, bm, mat, parent=None, smooth=False):
    if len(bm.verts) == 0:
        bm.free()
        return None
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = smooth
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    o.parent = parent
    return o


for cls, bm in BUCKETS.items():
    emit(f"Site_{cls}", bm, MAT[cls], smooth=cls in ("Tree", "Shrub", "Dirt", "Ridge", "Plain"))
for cls, bm in SLEW.items():
    emit(f"Crane_{cls}", bm, MAT[cls], parent=crane)
for cls, bm in TRUCK.items():
    emit(f"Truck_{cls}", bm, MAT[cls], parent=truck)

anchor("Anchor_Construction", (CX + 4, CY, 5 * FLOOR + 2))
anchor("Anchor_Crane", (CRX, CRY, CRH + 9))
anchor("Anchor_HotPanel", hot_pos)
anchor("Anchor_RoofLeak", leak_pos)
anchor("Anchor_Warehouse", (WX, WY, WH + 2))
anchor("Anchor_Homes", (76, 82, 6))
anchor("Anchor_Truck", (0, 0, 4), truck)

tris = 0
for o in scene.objects:
    if o.type == "MESH":
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
print("STATS tris", tris)

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_normals=True,
    export_texcoords=False,
    export_vertex_color="ACTIVE",
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
)
print("EXPORTED", OUT_GLB)

if OUT_PNG:
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 32
    cam_d.clip_end = 3000
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    cam.location = (-120, -170, 95)
    cam.rotation_euler = (Vector((20, 20, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun_d = bpy.data.lights.new("Sun", "SUN")
    sun_d.energy = 4.0
    sun_d.angle = math.radians(1.5)
    sun = bpy.data.objects.new("Sun", sun_d)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(55), 0, math.radians(-35))
    w = bpy.data.worlds.new("W")
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.55, 0.62, 0.7, 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = PNG_W
    scene.render.resolution_y = int(PNG_W * 9 / 16)
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = OUT_PNG
    bpy.ops.render.render(write_still=True)
    print("RENDERED", OUT_PNG)
