# Livrable développeur — Plateforme GCL (sujets, tableaux de bord et validation)

Programme Génération Contenu Local (GCL) — Incubateur GCL
Kinshasa, 7 novembre 2026

## Objet
Ce paquet contient tout ce qui est nécessaire pour développer la plateforme en ligne
du Programme : la spécification fonctionnelle, les règles de validation, les données
des 464 sujets et les cahiers des charges affichés dans l'application.

## À lire en premier — le cœur de la demande
**1. Specification_Tableaux_de_bord_et_routage_GCL-SPEC-DASH-2026-01** (.docx / .pdf)
Spécifie **le routage de chaque sujet vers les tableaux de bord selon le rôle** et
**le circuit de validation**. C'est le document directeur. Points impératifs :
- un sujet unique, projeté (jamais dupliqué) dans plusieurs tableaux de bord ;
- étudiant → par formation ; professeur → par spécialité ; centre de recherche →
  par domaines déclarés ; MPME/start-up → par services et compétences ;
- donneur d'ordre → **validation conforme au cahier des charges du sujet** ;
- institution → **validation institutionnelle** pour les sujets qui l'exigent (double
  validation entreprise + institution lorsque requis) ;
- administrateur → vue par **responsable de suivi et validation** (un par guichet) ;
- guichet / **transfert de technologie** et **partenaires** → tableaux dédiés.

## Spécification du module
**2. Cahier_des_charges_Module_Sujets_Validation_en_ligne_GCL-SPEC-VAL-2026-01** (.docx / .pdf)
Cahier des charges du module « sujets et validation » que le document 1 complète.

## Règles de validation
**3. Dossier_Validation_Cahiers_des_Charges_par_les_Entreprises_GCL-VAL-CDC-2026-01** (.docx / .pdf)
Comment un donneur d'ordre valide un sujet (conforme au cahier des charges).

## Données à ingérer
**4. Donnees_Sujets_GCL_464** (.json / .csv)
Les 464 sujets et leurs champs (voir chapitre 3 du document 1 pour le modèle de données).
C'est la source de vérité des sujets.

## Contenu affiché (cahiers des charges)
**5. Recueil_189_Cahiers_des_Charges_MPE_13_filieres** (.docx / .pdf) — 13 filières.
**6. Recueil_Complementaire_275_Cahiers_des_Charges** (.docx / .pdf) — sujets provinciaux.

## Modèle de consolidation
**7. Tableau_Suivi_Validation_Cahiers_des_Charges_GCL** (.xlsx)
États des sujets à reproduire dans le tableau de bord de l'administrateur.

## Rappels transversaux
- Toute validation est horodatée et rattachée à la version du cahier des charges validée.
- L'ouverture d'un sujet exige toutes les validations marquées requises (entreprise,
  et institution le cas échéant).
- Le financement applique la règle de l'apport « dans la limite des ressources de l'exercice ».
- Données personnelles : accès restreint par rôle, conformément à la Loi n° 20/017.

Contact : Incubateur Génération Contenu Local — Henrys ZAWADI ZAGABE, Président du Conseil d'administration.
