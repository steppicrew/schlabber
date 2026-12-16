# R8 rules for the release build (minifyEnabled in build.gradle).
#
# Capacitor keeps its plugins (classes extending com.getcapacitor.Plugin) with its own consumer
# rules, and the libraries (AndroidX, Health Connect, ADX) bring theirs. The app's own classes are
# few and small, so they are kept whole: the bridge, the manifest and ADX reach some of them only by
# name, and a missing class would show up only in the release build.
-keep class de.steppicrew.schlabber.** { *; }

# Readable stack traces in Play (with the uploaded mapping).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
