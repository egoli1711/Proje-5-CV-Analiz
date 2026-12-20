"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export function KvkkModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <div className="inline-flex items-center gap-2 text-brand mb-1">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              6698 Sayılı KVKK Aydınlatma Metni
            </span>
          </div>
          <DialogTitle>Kişisel Verilerin İşlenmesi ve Güvenlik Politikası</DialogTitle>
          <DialogDescription>
            Sürüm 1.0 • Yürürlük Tarihi: 19 Aralık 2026
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm text-slate-600 leading-relaxed max-h-[55vh] overflow-y-auto pr-2 scrollbar-thin">
          <section>
            <h4 className="font-bold text-navy mb-1">1. Veri Sorumlusu ve Amaç</h4>
            <p>
              CV INTELLIGENCE platformu olarak, yüklediğiniz özgeçmiş (PDF) dosyalarını ve profil
              bilgilerinizi yalnızca size özel CV ayrıştırma, kanıta dayalı kariyer analizi, iş
              piyasası eşleştirmesi ve kurumsal A4 PDF rapor üretimi amacıyla işliyoruz.
            </p>
          </section>

          <section>
            <h4 className="font-bold text-navy mb-1">2. İşlenen Kişisel Veri Kategorileri</h4>
            <ul className="list-disc pl-5 space-y-1">
              <li>Kimlik ve iletişim bilgileri (Ad Soyad, e-posta, telefon, konum).</li>
              <li>Mesleki deneyim, eğitim, yetkinlik, sertifika, proje ve yabancı dil verileri.</li>
              <li>İşlem güvenliği kayıtları (açık rıza zaman damgası, denetim kayıtları).</li>
            </ul>
          </section>

          <section>
            <h4 className="font-bold text-navy mb-1">
              3. Yapay Zekâ (LLM) Aktarımı ve Açık Rıza
            </h4>
            <p>
              Yapay zekâ destekli CV analizi yalnızca <strong>açık rızanız</strong> bulunuyorsa ve
              sunucuda bir LLM API anahtarı tanımlıysa harici analiz servisine iletilir. Rıza
              vermemeniz veya API anahtarı bulunmaması halinde CV veriniz dışarı gönderilmez;
              platform şeffaf biçimde yerel kural tabanlı analiz motorunu kullanır.
            </p>
          </section>

          <section>
            <h4 className="font-bold text-navy mb-1">4. Dosya Gizliliği ve Yetkilendirme</h4>
            <p>
              Yüklenen PDF dosyaları ve üretilen raporlar yalnızca size özel gizli depolama
              alanında tutulur. Her API isteğinde oturum doğrulaması ve kullanıcı sahipliği
              kontrolü uygulanır; diğer kullanıcılar verilerinize erişemez.
            </p>
          </section>

          <section>
            <h4 className="font-bold text-navy mb-1">5. KVKK Madde 11 Kapsamındaki Haklarınız</h4>
            <p>
              <strong>Profil ve Ayarlar</strong> sayfasından dilediğiniz zaman tüm kişisel
              verilerinizi JSON formatında indirebilir, açık rızalarınızı geri çekebilir,
              yüklediğiniz CV sürümlerini silebilir veya hesabınızı tüm bağlı dosyalarla birlikte
              kalıcı olarak kaldırabilirsiniz.
            </p>
          </section>
        </div>

        <DialogFooter>
          <Button variant="navy" onClick={() => onOpenChange(false)}>
            Anladım, Kapat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
