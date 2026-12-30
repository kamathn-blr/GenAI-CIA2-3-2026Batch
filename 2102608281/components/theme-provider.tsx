"use client";
import { useEffect,useState } from "react";
export function ThemeProvider({children}:{children:React.ReactNode}){const [ready,setReady]=useState(false);useEffect(()=>{const saved=localStorage.getItem("researchiq-theme")||"system";const dark=saved==="dark"||(saved==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=dark?"dark":"light";setReady(true);},[]);return <>{children}</>}
