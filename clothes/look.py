"""A picture of hung pieces while they are being made: blender -b -P look.py -- OUT.png WIDE X Y A.npz[@back|@side] ...; WIDE inches round X, Y."""
import sys
import bpy
import numpy as np
from math import radians, sin, cos

out, wide, cx, cy, *files = sys.argv[sys.argv.index('--') + 1:]
wide, cx, cy = float(wide), float(cx), float(cy)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
shades = [(.75, .73, .7), (.75, .73, .7), (.6, .66, .74), (.6, .66, .74), (.7, .6, .55), (.74, .68, .6), (.3, .2, .15), (.5, .4, .2), (.5, .5, .5)]
for i, f in enumerate(files):
    f, _, way = f.partition('@')
    g = np.load(f); t = radians({'': 0, 'back': 180, 'side': 55}[way]); x, y, z = g['x'].T
    v = np.c_[x * cos(t) - z * sin(t) + i * wide - cx, -(x * sin(t) + z * cos(t)), y - cy] / 10
    m = bpy.data.meshes.new('m'); m.from_pydata(v.tolist(), [], g['tri'].tolist())
    for c in shades:
        mat = bpy.data.materials.new('c'); mat.use_nodes = True; b = mat.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .9; m.materials.append(mat)
    if 'part' in g.files:
        m.polygons.foreach_set('material_index', g['part'][g['tri'][:, 0]].astype(np.int32))
    m.update(); m.shade_smooth()
    sc.collection.objects.link(bpy.data.objects.new('o', m))
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 4.2; sun.angle = radians(8); so = bpy.data.objects.new('s', sun); so.rotation_euler = (radians(48), 0, radians(-48)); sc.collection.objects.link(so)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .75, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
cam.type = 'ORTHO'; cam.ortho_scale = max(wide * len(files), 0) / 10; co.location = (wide * (len(files) - 1) / 20, -30, 0); co.rotation_euler = (radians(90), 0, 0)
sc.view_settings.view_transform = 'Standard'
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.cycles.max_bounces = 2
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
