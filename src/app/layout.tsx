import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
    title: 'Wrap me up | Quarterly Life Wrap Up',
    description: 'Aggregate your digital footprint to identify life trends, relationship health, and personal growth.',
};

export default function RootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <link
                    href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Space+Grotesk:wght@400;500;600;700&display=swap"
                    rel="stylesheet"
                />
            </head>
            <body>{children}</body>
        </html>
    );
}
