import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { db } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { LogIn, Shield } from "lucide-react";

const Login = () => {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) { toast.error("Please enter your staff code"); return; }
    setLoading(true);
    try {
      const staff = await db.findByCode(trimmed);
      if (!staff) { toast.error("Invalid staff code. Please try again."); return; }
      sessionStorage.setItem("fisco_user", JSON.stringify(staff));
      navigate(staff.role === "admin" ? "/admin" : "/timesheet");
      toast.success(`Welcome, ${staff.full_name}!`);
    } catch { toast.error("Connection error. Try again."); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 bg-primary">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center space-y-2">
          <div className="w-20 h-20 rounded-2xl bg-secondary flex items-center justify-center mx-auto mb-4 shadow-lg">
            <span className="text-secondary-foreground text-2xl font-black tracking-tight">F</span>
          </div>
          <h1 className="text-3xl font-bold text-primary-foreground tracking-tight">FISCO</h1>
          <p className="text-primary-foreground/70 text-sm">Employee Time Record System</p>
        </div>
        <Card className="border-0 shadow-2xl">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg text-center">Sign In</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium text-muted-foreground">Staff Code</label>
              <Input placeholder="Enter your staff code" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleLogin()} className="h-12 text-center text-lg font-mono tracking-widest uppercase" />
            </div>
            <Button onClick={handleLogin} disabled={loading} className="w-full h-12 text-base gap-2">
              <LogIn className="w-4 h-4" />{loading ? "Signing in..." : "Sign In"}
            </Button>
            <div className="pt-2 flex items-center gap-2 text-xs text-muted-foreground justify-center">
              <Shield className="w-3 h-3" /><span>Contact admin for your staff code</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Login;
