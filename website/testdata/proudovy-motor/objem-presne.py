# objem STEP z jádra, výchozí i se zadanou přesností; argument: soubor
import sys
from OCP.STEPControl import STEPControl_Reader
from OCP.GProp import GProp_GProps
from OCP.BRepGProp import BRepGProp
from OCP.TopExp import TopExp_Explorer as E
from OCP.TopAbs import *
from OCP.TopoDS import TopoDS
from OCP.BRepAdaptor import BRepAdaptor_Surface
r=STEPControl_Reader(); r.ReadFile(sys.argv[1]); r.TransferRoots(); s=r.OneShape()
g=GProp_GProps(); BRepGProp.VolumeProperties_s(s,g); print('rychle',g.Mass())
for e in(1e-4,1e-6):
    g=GProp_GProps(); print('presne',e,BRepGProp.VolumeProperties_s(s,g,e,False,False),g.Mass())
c={}; e=E(s,TopAbs_FACE)
while e.More():
    k=str(BRepAdaptor_Surface(TopoDS.Face_s(e.Current())).GetType()); c[k]=c.get(k,0)+1; e.Next()
print(c)
