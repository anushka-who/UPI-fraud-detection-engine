import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAlert, usePatchAlert } from '../api/hooks.js';
import { errorMessage } from '../api/client.js';
import TxnDetail from '../components/TxnDetail.jsx';
import { Badge, Button, Card, PageHeader, QueryState } from '../components/ui.jsx';
import { formatDateTime } from '../utils/format.js';

function Actions({ alert }) {
  const patch = usePatchAlert();
  const [notes, setNotes] = useState(alert.notes ?? '');
  useEffect(() => setNotes(alert.notes ?? ''), [alert.notes]);

  const run = (body) => patch.mutate({ id: alert._id, ...body });
  const resolved = alert.status !== 'open';

  return (
    <Card title="Resolve">
      <div className="space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Status</span>
          <Badge value={alert.status} />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500">Assigned to</span>
          <span className="font-medium">{alert.assignedTo?.name ?? 'Unassigned'}</span>
        </div>
        {alert.resolvedAt && (
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Resolved</span>
            <span>{formatDateTime(alert.resolvedAt)}</span>
          </div>
        )}
        <label className="block">
          <span className="text-slate-500">Analyst notes</span>
          <textarea
            className="mt-1 w-full rounded-md border border-slate-300 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            rows={4}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="What did you check? Who did you contact?"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            disabled={patch.isPending || notes === (alert.notes ?? '')}
            onClick={() => run({ notes })}
          >
            Save notes
          </Button>
          {alert.assignedTo?.email == null && (
            <Button
              variant="ghost"
              disabled={patch.isPending}
              onClick={() => run({ assignedTo: 'me' })}
            >
              Assign to me
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          {!resolved ? (
            <>
              <Button
                variant="danger"
                disabled={patch.isPending}
                onClick={() => run({ status: 'confirmed_fraud', notes })}
              >
                Confirm fraud
              </Button>
              <Button
                disabled={patch.isPending}
                onClick={() => run({ status: 'false_positive', notes })}
              >
                False positive
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              disabled={patch.isPending}
              onClick={() => run({ status: 'open' })}
            >
              Reopen
            </Button>
          )}
        </div>
        {alert.status !== 'confirmed_fraud' && !resolved && (
          <p className="text-xs text-slate-500">
            Confirming fraud puts the payee account on the watch list.
          </p>
        )}
        {patch.isError && (
          <p role="alert" className="text-sm text-red-600">
            {errorMessage(patch.error)}
          </p>
        )}
      </div>
    </Card>
  );
}

export default function AlertDetail() {
  const { id } = useParams();
  const query = useAlert(id);
  return (
    <>
      <PageHeader
        title="Alert detail"
        subtitle="Why this transaction was stopped, and what to do about it"
        actions={
          <Link
            to="/alerts"
            className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
          >
            ← Back to queue
          </Link>
        }
      />
      <QueryState query={query}>
        {(d) => (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <TxnDetail transaction={d.transaction} payer={d.payer} payee={d.payee} />
            </div>
            <div>
              <Actions alert={d.alert} />
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}
