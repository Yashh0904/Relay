"use client"

import { useAuth } from "@clerk/nextjs";
import { useEffect } from "react";

export default function Home() {
  const { isLoaded, isSignedIn, getToken } = useAuth();

  useEffect(() => {
    if(!isLoaded || !isSignedIn)  return;
    async function authorize() {
      const res = await fetch('http://localhost:5000/api/users/me', { headers: { Authorization: `Bearer ${await getToken({
        template: "dev-test",
      })}`}});

      console.log(await res.json())
    }
    authorize();
  }, [isSignedIn, isLoaded])

  return (
    <div>

    </div>
  );
}
