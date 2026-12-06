/**
 * app/(app)/profile/blocked.tsx — les membres que j'ai bloqués.
 *
 * Ouvert depuis les Paramètres (« Membres bloqués »). Exigé par Apple (1.2) :
 * un blocage doit pouvoir se défaire, et donc se retrouver.
 *
 * La liste vient du store des blocages (`store/blocks.store.ts`), relue à
 * l'ouverture : c'est la même que celle qui filtre le temps réel de la
 * messagerie, un déblocage ici vaut donc partout, tout de suite.
 */
import { useEffect } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { ScreenHeader } from "@/components/ui/ScreenHeader";
import { SkeletonListRow } from "@/components/ui/Skeleton";
import { COMMENT_BLOQUER, EFFET_BLOCAGE_PLURIEL, confirmerDeblocage } from "@/lib/blocage";
import { roleLabelLong } from "@/lib/roles";
import { useBlocksStore } from "@/store/blocks.store";
import type { Block } from "@/types/moderation.types";
import { GUTTER, HIT, Ink, Space, Surface, Type, UIType } from "@/theme";

export default function BlockedMembersScreen() {
  const router = useRouter();
  const blocks = useBlocksStore((s) => s.blocks);
  const status = useBlocksStore((s) => s.status);
  const load = useBlocksStore((s) => s.load);

  useEffect(() => {
    void load();
  }, [load]);

  const retour = () => (router.canGoBack() ? router.back() : router.replace("/profile/settings"));

  const ligne = ({ item }: { item: Block }) => {
    const m = item.user;
    const sousTitre = [m.role ? roleLabelLong(m.role) : null, m.daara_name || "Sans Daara"].filter(Boolean).join(" · ");
    return (
      <View style={styles.row}>
        <Avatar uri={m.avatar} name={m.name} size={40} />
        <View style={styles.rowText}>
          <Text style={styles.rowName} numberOfLines={1}>
            {m.name}
          </Text>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {sousTitre}
          </Text>
        </View>
        <Button
          label="Débloquer"
          variant="outline"
          size="md"
          fullWidth={false}
          onPress={() => confirmerDeblocage({ id: m.id, name: m.name })}
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScreenHeader title="Membres bloqués" onBack={retour} />

      {status === "loading" || status === "idle" ? (
        <View style={styles.content}>
          <SkeletonListRow />
          <SkeletonListRow />
          <SkeletonListRow />
        </View>
      ) : status === "failed" ? (
        <View style={styles.content}>
          <ErrorState body="La liste des membres bloqués n'a pas pu être chargée." onRetry={() => void load()} />
        </View>
      ) : (
        <FlatList
          data={blocks}
          keyExtractor={(b) => String(b.user.id)}
          renderItem={ligne}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            blocks.length > 0 ? <Text style={styles.note}>{`${EFFET_BLOCAGE_PLURIEL} ${COMMENT_BLOQUER}`}</Text> : undefined
          }
          ListEmptyComponent={<EmptyState title="Vous n'avez bloqué personne." body={COMMENT_BLOQUER} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Surface.default },
  content: { paddingHorizontal: GUTTER, paddingTop: Space.lg, paddingBottom: Space.xxl, gap: Space.xs },
  note: { ...Type.label, color: Ink[500], marginBottom: Space.md },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Space.md,
    minHeight: HIT + 16,
    paddingVertical: Space.sm,
  },
  rowText: { flex: 1, gap: 2 },
  rowName: { ...UIType.rowTitle, color: Ink[900] },
  rowMeta: { ...Type.micro, color: Ink[500] },
});
