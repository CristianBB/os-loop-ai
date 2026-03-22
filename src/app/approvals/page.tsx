'use client';

import { useEffect, useState } from 'react';
import { useApprovalStore } from '@/stores/approval-store-context';
import { ApprovalList } from '@/components/approvals/approval-list';
import { ApprovalDetailPanel } from '@/components/approvals/approval-detail-panel';
import { SidebarNav } from '@/components/layout/sidebar-nav';

export default function ApprovalsPage() {
  const pendingApprovals = useApprovalStore((s) => s.pendingApprovals);
  const resolvedApprovals = useApprovalStore((s) => s.resolvedApprovals);
  const selectedApprovalId = useApprovalStore((s) => s.selectedApprovalId);
  const loading = useApprovalStore((s) => s.loading);
  const loadPendingApprovals = useApprovalStore((s) => s.loadPendingApprovals);
  const loadResolvedApprovals = useApprovalStore((s) => s.loadResolvedApprovals);
  const approveRequest = useApprovalStore((s) => s.approveRequest);
  const denyRequest = useApprovalStore((s) => s.denyRequest);
  const cancelRequest = useApprovalStore((s) => s.cancelRequest);
  const selectApproval = useApprovalStore((s) => s.selectApproval);

  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    void loadPendingApprovals();
    void loadResolvedApprovals();
  }, [loadPendingApprovals, loadResolvedApprovals]);

  const allApprovals = [...pendingApprovals, ...resolvedApprovals];
  const selectedRequest = allApprovals.find((r) => r.id === selectedApprovalId) ?? null;

  return (
    <div className="grid h-screen grid-cols-[260px_1fr]">
      <nav className="h-full border-r border-sidebar-border bg-sidebar" aria-label="Main navigation">
        <SidebarNav />
      </nav>
      <main className="h-full overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-muted-foreground">Loading approvals...</p>
          </div>
        ) : (
          <div className="flex h-full">
            <div className="flex-1 p-6 space-y-6 overflow-y-auto">
              <h1 className="text-lg font-semibold">Approval Center</h1>

              <section>
                <h2 className="text-sm font-medium mb-3">Pending Approvals</h2>
                <ApprovalList
                  approvals={pendingApprovals}
                  onApprove={approveRequest}
                  onDeny={denyRequest}
                  onCancel={cancelRequest}
                  onSelect={selectApproval}
                  emptyMessage="No pending approval requests"
                />
              </section>

              <section>
                <button
                  className="text-sm text-muted-foreground hover:text-foreground"
                  onClick={() => setShowResolved(!showResolved)}
                >
                  {showResolved ? 'Hide' : 'Show'} Resolved ({resolvedApprovals.length})
                </button>
                {showResolved && (
                  <div className="mt-3">
                    <ApprovalList
                      approvals={resolvedApprovals}
                      onApprove={approveRequest}
                      onDeny={denyRequest}
                      onCancel={cancelRequest}
                      onSelect={selectApproval}
                      emptyMessage="No resolved approvals"
                    />
                  </div>
                )}
              </section>
            </div>

            {selectedRequest && (
              <div className="w-80 border-l border-border p-4 overflow-y-auto">
                <ApprovalDetailPanel
                  request={selectedRequest}
                  onApprove={approveRequest}
                  onDeny={denyRequest}
                  onCancel={cancelRequest}
                  onClose={() => selectApproval(null)}
                />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
