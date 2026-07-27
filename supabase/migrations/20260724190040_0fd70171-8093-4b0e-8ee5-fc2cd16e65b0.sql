
CREATE POLICY "barber-photos: public read"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'barber-photos');

CREATE POLICY "barber-photos: admin insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'barber-photos' AND public.has_role(auth.uid(),'admin'));

CREATE POLICY "barber-photos: admin update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'barber-photos' AND public.has_role(auth.uid(),'admin'))
  WITH CHECK (bucket_id = 'barber-photos' AND public.has_role(auth.uid(),'admin'));

CREATE POLICY "barber-photos: admin delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'barber-photos' AND public.has_role(auth.uid(),'admin'));
