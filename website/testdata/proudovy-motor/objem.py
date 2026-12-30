# nezávislý objem STEP: ze sítě (dvě jemnosti + dopočet chyby); argumenty: soubory
import sys
from OCP.STEPControl import STEPControl_Reader
from OCP.TopExp import TopExp_Explorer as E
from OCP.TopAbs import *
from OCP.BRepMesh import BRepMesh_IncrementalMesh as M
from OCP.BRepTools import BRepTools
from OCP.BRep import BRep_Tool
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
def D(s):
    b=Bnd_Box(); BRepBndLib.Add_s(s,b); return b.SquareExtent()**.5
def vol(s,a):
    BRepTools.Clean_s(s); M(s,a*D(s),False,.35,False); v=0; e=E(s,TopAbs_FACE)
    while e.More():
        f=TopoDS.Face_s(e.Current()); l=TopLoc_Location(); t=BRep_Tool.Triangulation_s(f,l)
        if t is None: return None
        T=l.Transformation()
        P=[]
        for i in range(t.NbNodes()):
            q=t.Node(i+1).Transformed(T); P.append((q.X(),q.Y(),q.Z()))
        w=0
        for i in range(t.NbTriangles()):
            x,y,z=t.Triangle(i+1).Get(); A,B,C=P[x-1],P[y-1],P[z-1]
            w+=A[0]*(B[1]*C[2]-B[2]*C[1])+A[1]*(B[2]*C[0]-B[0]*C[2])+A[2]*(B[0]*C[1]-B[1]*C[0])
        w/=6
        v+=-w if f.Orientation()==TopAbs_REVERSED else w; e.Next()
    return v
for p in sys.argv[1:]:
    r=STEPControl_Reader(); r.ReadFile(p); r.TransferRoots(); s=r.OneShape()
    a,b=vol(s,4e-4),vol(s,1e-4)
    print(p,'chyba site' if a is None or b is None else '%.8g %.3g'%(b+(b-a)/3,abs(b-a)),sep='	',flush=True)
