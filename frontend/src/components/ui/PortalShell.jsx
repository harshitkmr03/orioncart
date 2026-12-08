import React from 'react';

/**
 * Shared portal layout shell for Account, Seller, Driver, and Admin workspaces.
 */
const PortalShell = ({
    badge = 'Workspace',
    title,
    subtitle,
    tabs = [],
    activeTab,
    onTabChange,
    headerActions = null,
    sidebarFooter = null,
    children,
}) => {
    return (
        <div className="min-h-screen bg-slate-50">
            <div className="border-b border-slate-200/80 bg-white">
                <div className="container mx-auto px-4 py-6 lg:py-8">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                        <div>
                            <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
                                {badge}
                            </span>
                            <h1 className="mt-2.5 text-2xl font-bold text-slate-900 md:text-3xl">{title}</h1>
                            {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
                        </div>
                        {headerActions && <div className="flex flex-wrap items-center gap-3">{headerActions}</div>}
                    </div>
                </div>
            </div>

            <div className="container mx-auto px-4 py-6 lg:py-8">
                {tabs.length > 0 ? (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
                        <aside className="min-w-0 lg:sticky lg:top-24">
                            <nav
                                aria-label={`${title} sections`}
                                className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:rounded-2xl lg:border lg:border-slate-200 lg:bg-white lg:p-2 lg:shadow-sm"
                            >
                                {tabs.map((tab) => {
                                    const Icon = tab.icon;
                                    const isActive = activeTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => onTabChange?.(tab.id)}
                                            className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                                                isActive
                                                    ? 'bg-primary text-white shadow-sm'
                                                    : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:bg-transparent'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2.5">
                                                {Icon && <Icon className="h-4 w-4 shrink-0" />}
                                                <span>{tab.label}</span>
                                            </span>
                                            {tab.badge != null && tab.badge !== '' && (
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                                                        isActive
                                                            ? 'bg-white/20 text-white'
                                                            : 'bg-slate-100 text-slate-700'
                                                    }`}
                                                >
                                                    {tab.badge}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </nav>
                            {sidebarFooter && <div className="mt-4 hidden lg:block">{sidebarFooter}</div>}
                        </aside>
                        <div className="min-w-0 space-y-6">{children}</div>
                    </div>
                ) : (
                    <div className="space-y-6">{children}</div>
                )}
            </div>
        </div>
    );
};

export default PortalShell;
