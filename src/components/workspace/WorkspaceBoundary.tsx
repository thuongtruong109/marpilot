'use client';
import { SectionTitle } from '@/components/ui/SectionTitle';

import { Component, type ReactNode } from 'react';
import { downloadFile, exportRawRecovery } from '@/lib/workspace-storage';

export class WorkspaceBoundary extends Component<
  { children: ReactNode; onRecover: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error(
      JSON.stringify({ event: 'workspace_render_error', name: error.name })
    );
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section
        role="alert"
        className="enterprise-card rounded-2xl p-6 space-y-3"
      >
        <SectionTitle as="h2" icon="alert" className="font-bold text-lg">
          Phân hệ gặp lỗi hiển thị
        </SectionTitle>
        <p className="text-sm text-slate-600">
          Dữ liệu không bị tự đặt lại. Bạn có thể thử mở lại hoặc tải bản phục
          hồi để giữ dữ liệu gốc.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            className="workspace-button"
            onClick={() => this.setState({ failed: false })}
          >
            Thử mở lại
          </button>
          <button className="workspace-button" onClick={this.props.onRecover}>
            Mở Data & AI
          </button>
          <button
            className="workspace-button"
            onClick={async () =>
              downloadFile(
                'marpilot-recovery.json',
                JSON.stringify(await exportRawRecovery(), null, 2)
              )
            }
          >
            Tải bản phục hồi
          </button>
        </div>
      </section>
    );
  }
}
