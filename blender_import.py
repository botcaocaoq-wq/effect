# Blender helper: run this script in Blender's Scripting workspace.
# Select the first PNG in your exported sequence when prompted.
import bpy
from bpy_extras.io_utils import ImportHelper
from bpy.props import StringProperty
from bpy.types import Operator

class VFX_OT_import_sequence(Operator, ImportHelper):
    bl_idname = "vfx.import_png_sequence"
    bl_label = "Import VFX PNG Sequence"
    filename_ext = ".png"
    filter_glob: StringProperty(default="*.png", options={"HIDDEN"})

    def execute(self, context):
        import os, re
        folder = os.path.dirname(self.filepath)
        first = os.path.basename(self.filepath)
        match = re.match(r"(.*?)(\\d+)(\\.png)$", first, re.I)
        if not match:
            self.report({"ERROR"}, "Choose a numbered PNG sequence frame, e.g. frame_00000.png")
            return {"CANCELLED"}
        prefix, digits, ext = match.groups()
        pattern = re.compile(r"^" + re.escape(prefix) + r"(\\d+)" + re.escape(ext) + r"$", re.I)
        names = sorted((n for n in os.listdir(folder) if pattern.match(n)), key=lambda n: int(pattern.match(n).group(1)))
        if not names:
            self.report({"ERROR"}, "No matching sequence frames found.")
            return {"CANCELLED"}
        images = [bpy.data.images.load(os.path.join(folder, n), check_existing=False) for n in names]
        image = images[0]
        image.source = "SEQUENCE"
        image.filepath = os.path.join(folder, prefix + "####" + ext)
        image.frame_duration = len(images)
        bpy.ops.mesh.primitive_plane_add(size=2)
        obj = context.object
        mat = bpy.data.materials.new("VFX_Transparent_Sequence")
        mat.use_nodes = True
        nodes = mat.node_tree.nodes
        nodes.clear()
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        tex.image_user.frame_duration = len(images)
        tex.image_user.use_auto_refresh = True
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")
        output = nodes.new("ShaderNodeOutputMaterial")
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        mat.node_tree.links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "DITHERED"
        obj.data.materials.append(mat)
        scene = context.scene
        scene.render.fps = 30
        scene.frame_start = 1
        scene.frame_end = len(names)
        self.report({"INFO"}, f"Imported {len(names)} frames on a plane. No manual keyframes required.")
        return {"FINISHED"}

def menu_func(self, context):
    self.layout.operator(VFX_OT_import_sequence.bl_idname, text="VFX PNG Sequence")

def register():
    bpy.utils.register_class(VFX_OT_import_sequence)
    bpy.types.TOPBAR_MT_file_import.append(menu_func)

def unregister():
    bpy.types.TOPBAR_MT_file_import.remove(menu_func)
    bpy.utils.unregister_class(VFX_OT_import_sequence)

if __name__ == "__main__":
    register()
