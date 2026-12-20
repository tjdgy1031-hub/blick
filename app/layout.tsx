import "./globals.css";
export const metadata = {
  title: "블릭 BLICK | 레고 랜덤팩",
  description: "블릭에서 시리즈별 수록 상품과 잔여 확률을 확인하세요.",
  icons: { icon: "/favicon.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
