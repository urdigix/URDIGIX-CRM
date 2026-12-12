import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { authService } from '../../services/dataService';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import { Mail, Lock } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [reset,setReset]=useState(false);
  const [code,setCode]=useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      toast.error('Please fill in all fields.');
      return;
    }

    setLoading(true);
    try {
      const response = await authService.login({ email, password });
      login(response.user as any, response.token);
      toast.success('Logged in successfully!');
      navigate('/');
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      toast.error(status === 401 ? 'Incorrect email or password.' : 'Sign-in is unavailable right now. Try again shortly.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">Welcome back</h2>
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Sign in to your account</p>
      </div>

      {reset ? <form className="flex flex-col gap-4" onSubmit={async e=>{
        e.preventDefault();
        try {
          await authService.resetPassword(code.trim(),password);
          setReset(false);setCode('');setPassword('');toast.success('Password changed. Sign in again.');
        } catch {toast.error('Check the reset code and password length.');}
      }}>
        <Input label="Reset code from email" value={code} onChange={e=>setCode(e.target.value)} required/>
        <Input label="New password (12–72 characters)" type="password" autoComplete="new-password" minLength={12} maxLength={72} value={password} onChange={e=>setPassword(e.target.value)} required/>
        <Button type="submit">Change password</Button>
        <button type="button" onClick={()=>{setReset(false);setPassword('');setCode('')}}>Back to login</button>
      </form> : <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          type="email"
          autoComplete="username"
          label="Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="admin@urdigix.com"
          iconLeft={<Mail className="h-4 w-4" />}
          required
        />

        <Input
          type="password"
          autoComplete="current-password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          iconLeft={<Lock className="h-4 w-4" />}
          required
        />

        <Button type="submit" loading={loading} className="w-full mt-2">
          Sign In
        </Button>
        <button type="button" onClick={async()=>{
          if (!email) return toast.error('Enter your email address first.');
          try {await authService.forgotPassword(email);setPassword('');setReset(true);toast('If eligible, check your inbox for a code.');}
          catch {toast.error('Password recovery is unavailable.');}
        }}>Forgot password?</button>
      </form>}

      {import.meta.env.DEV && (
        <div className="text-center text-xs font-semibold text-slate-400 mt-4">
          Don't have an account?{' '}
          <Link to="/register" className="text-primary-600 dark:text-primary-400 hover:underline">
            Sign Up
          </Link>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
