import { Suspense } from "react";
import AuthLayout from "./auth-layout";
import LoginForm from "./login-form";

export const metadata = {
  title: "Login - Party Strap",
};

export default function LoginPage() {
  return (
    <AuthLayout>
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
