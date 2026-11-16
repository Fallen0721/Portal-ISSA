import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { useAuth } from '../../hooks/useAuth';
import { useSseNotifications } from '../../hooks/useSseNotifications';

export const Shell = () => {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const { portal } = useAuth();
    useSseNotifications();

    // Aplica el tema del portal activo (colores + tipografía) y el título de la
    // pestaña al documento.
    useEffect(() => {
        document.documentElement.dataset.portal = portal;
        document.title = portal === 'fia' ? 'Portal FIA' : 'Portal ISSA';
        return () => {
            delete document.documentElement.dataset.portal;
            document.title = 'Portal ISSA';
        };
    }, [portal]);

    return (
        <div className="flex h-screen bg-slate-50 overflow-hidden">
            <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

            <div className="flex-1 flex flex-col min-w-0">
                <Topbar onMenuClick={() => setSidebarOpen(true)} />

                <main className="flex-1 overflow-y-auto p-4 md:p-8 scroll-smooth">
                    <div className="max-w-7xl mx-auto space-y-8">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
};
