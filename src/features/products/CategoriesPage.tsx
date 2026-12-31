import { Pencil, Plus, Shapes, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button, Checkbox, Field, IconButton, Input, Textarea } from '@/components/ui/controls';
import { LinkTabs, PageHeader } from '@/components/ui/data';
import { Badge, Card, Confirm, Empty, ErrorState, Modal, Notice, Skeleton } from '@/components/ui/feedback';
import { useGet, useSave } from '@/hooks/useApi';
import { useChecked } from '@/hooks/useChecked';
import { send } from '@/lib/api';
import { plural } from '@/lib/format';
import { useCan } from '@/stores/auth.store';
import type { Category } from '@/types';
import { PRODUCT_TABS } from './ProductsPage';

export const CategoryForm = ({ category, onClose, onSaved }: { category?: Category; onClose: () => void; onSaved?: (c: Category) => void }) => {
  const [v, setV] = useState({ name: category?.name ?? '', description: category?.description ?? '', is_active: category?.is_active ?? true });
  const save = useSave(() => (category ? send<Category>('patch', `/categories/${category._id}`, v) : send<Category>('post', '/categories', v)), { success: category ? 'Category updated' : 'Category created', inlineError: true, onDone: (c) => { onSaved?.(c); onClose(); } });
  const { errors, notice, submit, refuse } = useChecked(v, (x) => ({ name: !x.name.trim() ? 'Enter the category name' : x.name.trim().length < 2 && 'At least 2 letters' }));
  return (
    <Modal title={category ? 'Edit category' : 'New category'} size="sm" onClose={onClose} onSubmit={submit(() => save.mutate(undefined, { onError: refuse }))} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" busy={save.isPending}>{category ? 'Save changes' : 'Create category'}</Button></>}>
      {notice && <Notice>{notice}</Notice>}
      <Field label="Name" error={errors.name}>{(a) => <Input {...a} maxLength={80} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />}</Field>
      <Field label="Description" optional error={errors.description}>{(a) => <Textarea rows={2} {...a} maxLength={500} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
      <Checkbox label="Active" hint="Inactive categories cannot be chosen for new products." checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />
    </Modal>
  );
};
export const CategoriesPage = () => {
  const { data, error, refetch } = useGet<Category[]>('/categories');
  const manage = useCan()('products.manage');
  const [editing, setEditing] = useState<Category | true | null>(null);
  const [removing, setRemoving] = useState<Category | null>(null);
  const remove = useSave((id: string) => send('delete', `/categories/${id}`), { success: 'Category deleted' });
  return (
    <>
      <PageHeader title="Products">{manage && <Button onClick={() => setEditing(true)}><Plus className="size-4" />Add category</Button>}</PageHeader>
      <LinkTabs label="Products" tabs={PRODUCT_TABS} />
      <Card flush>
        {error ? <ErrorState error={error} retry={refetch} /> : !data ? <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : !data.length ? <Empty icon={Shapes} title="No categories yet" text="Categories group your products, for example NFC cards or Google Review stands." /> : (
          <ul className="divide-y divide-line">
            {data.map((c) => (
              <li key={c._id} className="flex items-center gap-3 px-4 py-4 sm:px-6">
                <div className="min-w-0 flex-1"><p className="font-medium">{c.name}</p>{c.description && <p className="text-soft">{c.description}</p>}<Link to={`/products?category=${c._id}`} className="tap text-sm text-muted underline">{plural(c.product_count, 'product')}</Link></div>
                {!c.is_active && <Badge>Inactive</Badge>}
                {manage && <><IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil /></IconButton><IconButton label={c.product_count ? 'Move its products first' : `Delete ${c.name}`} disabled={c.product_count > 0} onClick={() => setRemoving(c)}><Trash2 /></IconButton></>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && <CategoryForm category={editing === true ? undefined : editing} onClose={() => setEditing(null)} />}
      {removing && <Confirm title={`Delete ${removing.name}?`} text="This cannot be undone." confirm="Delete category" danger busy={remove.isPending} onClose={() => setRemoving(null)} onConfirm={() => remove.mutate(removing._id, { onSettled: () => setRemoving(null) })} />}
    </>
  );
};
